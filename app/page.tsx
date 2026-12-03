import Link from "next/link";

/**
 * Placeholder landing page. Replaced in T06 by the real console, once the
 * planner and renderer exist.
 */
export default function Home() {
  return (
    <main
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center"
      style={{ padding: "var(--pad)", gap: "var(--gap)" }}
    >
      <p className="font-mono uppercase" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        SNH&rsquo;26 · Web Development · WD-02
      </p>
      <h1 className="font-semibold tracking-tight" style={{ fontSize: "calc(var(--fs) * 2.2)" }}>
        MorphDesk
      </h1>
      <p style={{ color: "var(--text-secondary)" }}>
        An interface that rebuilds its structure around what you are trying to do and what you need. Work in
        progress: the component layer is ready and the planner is next.
      </p>
      <p>
        <Link
          href="/gallery"
          className="inline-flex items-center rounded-[var(--radius)] border font-medium"
          style={{
            minHeight: "var(--target)",
            paddingInline: "var(--pad)",
            borderColor: "var(--border)",
            background: "var(--surface-1)",
          }}
        >
          Open the component gallery
        </Link>
      </p>
      <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        All data shown is synthetic.
      </p>
    </main>
  );
}
