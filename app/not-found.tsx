import Link from "next/link";

export const metadata = { title: "Page not found · MorphDesk" };

/** A wrong link should still lead somewhere useful, not to a bare "404". */
export default function NotFound() {
  return (
    <main id="not-found-main" tabIndex={-1} data-density="comfortable" className="mx-auto flex max-w-xl flex-col" style={{ padding: "calc(var(--pad) * 2) var(--pad)", gap: "var(--gap)" }}>
      <h1 className="font-semibold tracking-tight" style={{ fontSize: "calc(var(--fs) * 1.35)" }}>
        Page not found
      </h1>
      <p style={{ color: "var(--text-secondary)" }}>There is nothing at this address. These are the pages that exist:</p>
      <ul className="list-disc pl-5" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <li>
          <Link href="/" className="underline">The payments console</Link>, where the demo starts
        </li>
        <li>
          <Link href="/claims" className="underline">Claims intake</Link>, the second domain
        </li>
        <li>
          <Link href="/bench" className="underline">The benchmark</Link> and <Link href="/baseline" className="underline">the baseline it is compared with</Link>
        </li>
        <li>
          <Link href="/gallery" className="underline">Every component at every density</Link>
        </li>
      </ul>
    </main>
  );
}
