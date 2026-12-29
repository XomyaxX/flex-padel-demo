export function DemoDataBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return <span className="demo-data-badge">демо-данные</span>;
}
