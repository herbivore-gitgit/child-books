export function ComingSoon({ title, description, phase }: { title: string; description: string; phase: 2 | 3 }) {
  return (
    <section className="card mx-auto max-w-xl p-8 text-center">
      <p className="font-mono text-xs tracking-wide text-amber-300">{phase}단계에서 열려요</p>
      <h1 className="font-editorial mt-2 text-2xl">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed">{description}</p>
    </section>
  );
}
