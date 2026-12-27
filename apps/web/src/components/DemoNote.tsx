export function DemoNote() {
  if (import.meta.env.VITE_DEMO_MODE !== 'true') {
    return null;
  }

  return (
    <p className="text-sm text-muted mb-4 print:hidden">
      Demo data. The people, addresses and phone numbers here are invented.
    </p>
  );
}
