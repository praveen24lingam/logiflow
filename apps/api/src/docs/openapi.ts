import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { listAuditLogsQuerySchema } from '../modules/auditLogs/auditLogs.schemas.js';
import { loginSchema, registerSchema } from '../modules/auth/auth.schemas.js';
import {
  createDriverSchema,
  listDriversQuerySchema,
} from '../modules/drivers/drivers.schemas.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from '../modules/notifications/notifications.schemas.js';
import {
  assignDriverSchema,
  createShipmentSchema,
  listShipmentsQuerySchema,
  shipmentIdParamsSchema,
  updateStatusSchema,
} from '../modules/shipments/shipments.schemas.js';

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  const bearer = [{ bearerAuth: [] }];

  registry.registerPath({
    method: 'get',
    path: '/api/health',
    tags: ['Health'],
    summary: 'Health check',
    responses: { 200: { description: 'Service status' } },
  });

  // Auth
  registry.registerPath({
    method: 'post',
    path: '/api/auth/register',
    tags: ['Auth'],
    summary: 'Register a customer account',
    request: { body: { content: { 'application/json': { schema: registerSchema } } } },
    responses: { 201: { description: 'Registered' }, 409: { description: 'EMAIL_TAKEN' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/auth/login',
    tags: ['Auth'],
    summary: 'Sign in with email and password',
    request: { body: { content: { 'application/json': { schema: loginSchema } } } },
    responses: { 200: { description: 'Signed in' }, 401: { description: 'INVALID_CREDENTIALS' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/auth/refresh',
    tags: ['Auth'],
    summary: 'Rotate refresh cookie and issue a new access token',
    responses: { 200: { description: 'Refreshed' }, 401: { description: 'REFRESH_TOKEN_INVALID' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/auth/logout',
    tags: ['Auth'],
    summary: 'End session family and clear refresh cookie',
    responses: { 204: { description: 'Signed out' } },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/auth/me',
    tags: ['Auth'],
    summary: 'Current signed-in user',
    security: bearer,
    responses: { 200: { description: 'User profile' } },
  });

  // Shipments
  registry.registerPath({
    method: 'post',
    path: '/api/shipments',
    tags: ['Shipments'],
    summary: 'Book a shipment (requires Idempotency-Key UUID header)',
    security: bearer,
    request: { body: { content: { 'application/json': { schema: createShipmentSchema } } } },
    responses: {
      201: { description: 'ShipmentDetail' },
      400: { description: 'VALIDATION_ERROR or IDEMPOTENCY_KEY_REQUIRED' },
      422: { description: 'IDEMPOTENCY_KEY_REUSED' },
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/shipments',
    tags: ['Shipments'],
    summary: 'List shipments inside the caller scope',
    security: bearer,
    request: { query: listShipmentsQuerySchema },
    responses: { 200: { description: 'Paginated ShipmentListItem list' } },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/shipments/current',
    tags: ['Shipments'],
    summary: 'Get active shipment for the signed-in driver',
    security: bearer,
    responses: { 200: { description: 'ShipmentDetail or null' } },
  });
  registry.registerPath({
    method: 'get',
    path: '/api/shipments/{shipmentId}',
    tags: ['Shipments'],
    summary: 'Get shipment detail inside the caller scope',
    security: bearer,
    request: { params: shipmentIdParamsSchema },
    responses: { 200: { description: 'ShipmentDetail' }, 404: { description: 'SHIPMENT_NOT_FOUND' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/shipments/{shipmentId}/assign',
    tags: ['Shipments'],
    summary: 'Assign or reassign a driver to a shipment',
    security: bearer,
    request: {
      params: shipmentIdParamsSchema,
      body: { content: { 'application/json': { schema: assignDriverSchema } } },
    },
    responses: {
      200: { description: 'ShipmentDetail' },
      409: { description: 'DRIVER_BUSY, SHIPMENT_CHANGED, or INVALID_STATUS_TRANSITION' },
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/shipments/{shipmentId}/status',
    tags: ['Shipments'],
    summary: 'Move assigned shipment one step forward',
    security: bearer,
    request: {
      params: shipmentIdParamsSchema,
      body: { content: { 'application/json': { schema: updateStatusSchema } } },
    },
    responses: { 200: { description: 'ShipmentDetail' }, 409: { description: 'INVALID_STATUS_TRANSITION' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/shipments/{shipmentId}/cancel',
    tags: ['Shipments'],
    summary: 'Cancel a customer shipment before pickup',
    security: bearer,
    request: { params: shipmentIdParamsSchema },
    responses: { 200: { description: 'ShipmentDetail' }, 409: { description: 'INVALID_STATUS_TRANSITION' } },
  });

  // Drivers
  registry.registerPath({
    method: 'get',
    path: '/api/drivers',
    tags: ['Drivers'],
    summary: 'List drivers with free drivers first',
    security: bearer,
    request: { query: listDriversQuerySchema },
    responses: { 200: { description: 'Paginated DriverListItem list' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/drivers',
    tags: ['Drivers'],
    summary: 'Create a driver account',
    security: bearer,
    request: { body: { content: { 'application/json': { schema: createDriverSchema } } } },
    responses: { 201: { description: 'Created driver' }, 409: { description: 'EMAIL_TAKEN' } },
  });

  // Notifications
  registry.registerPath({
    method: 'get',
    path: '/api/notifications',
    tags: ['Notifications'],
    summary: 'List email notifications',
    security: bearer,
    request: { query: listNotificationsQuerySchema },
    responses: { 200: { description: 'Paginated Notification list' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/api/notifications/{notificationId}/retry',
    tags: ['Notifications'],
    summary: 'Retry a failed email notification',
    security: bearer,
    request: { params: notificationIdParamsSchema },
    responses: { 202: { description: 'Queued again' }, 409: { description: 'NOTIFICATION_NOT_FAILED' } },
  });

  // Audit logs
  registry.registerPath({
    method: 'get',
    path: '/api/audit-logs',
    tags: ['Audit logs'],
    summary: 'List immutable audit records',
    security: bearer,
    request: { query: listAuditLogsQuerySchema },
    responses: { 200: { description: 'Paginated AuditLog list' } },
  });

  // Dashboard
  registry.registerPath({
    method: 'get',
    path: '/api/dashboard',
    tags: ['Dashboard'],
    summary: 'Status counts, delayed shipments, and 14-day IST deliveries',
    security: bearer,
    responses: { 200: { description: 'Dashboard data' } },
  });

  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'LogiFlow API',
      version: '2.0.0',
      description: 'Shipment and delivery management API built from Zod schemas.',
    },
  });
}

export function createDocsRouter(): Router {
  const router = Router();
  const document = buildOpenApiDocument();

  router.get('/openapi.json', (_req, res) => {
    res.status(200).json(document);
  });
  router.use('/docs', swaggerUi.serve, swaggerUi.setup(document));

  return router;
}
