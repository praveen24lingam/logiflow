import mongoose from 'mongoose';
import type { SignedInUser } from '../../middleware/requireAuth.js';

export function shipmentScope(user: SignedInUser): Record<string, unknown> {
  switch (user.role) {
    case 'ADMIN':
      return {};
    case 'CUSTOMER':
      return { customerId: new mongoose.Types.ObjectId(user.id) };
    case 'DRIVER':
      return { driverId: new mongoose.Types.ObjectId(user.id) };
  }
}
