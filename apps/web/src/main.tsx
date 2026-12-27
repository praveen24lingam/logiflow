import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import './index.css';

interface HealthResponse {
  service: string;
  status: string;
  database: string;
  queue: string;
  worker: string;
}

const queryClient = new QueryClient();

function HealthPage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async (): Promise<HealthResponse> => {
      const response = await fetch('/api/health');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.json() as Promise<HealthResponse>;
    },
  });

  return (
    <main>
      <h1>LogiFlow</h1>
      {health.isPending && <p>Checking API health…</p>}
      {health.isError && <p>Could not reach /api/health: {health.error.message}</p>}
      {health.isSuccess && <pre>{JSON.stringify(health.data, null, 2)}</pre>}
    </main>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<HealthPage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
