export function generateStaticParams() {
  return [{ id: "tn-smart" }, { id: "tn-mix" }, { id: "tn-open" }, { id: "tn-sat-mix" }];
}

export const dynamicParams = false;

export default function TournamentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
