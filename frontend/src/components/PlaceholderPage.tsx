import { Link } from 'react-router';

/** A page with a heading and a note, for pages that have no content yet. */
export function PlaceholderPage({ title, note }: { title: string; note: string }) {
  return (
    <div className="border-line rounded-2xl border border-dashed bg-white p-10 text-center">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      <p className="text-muted mt-2">{note}</p>
      <Link to="/" className="text-coral mt-4 inline-block font-bold underline">
        Back to events
      </Link>
    </div>
  );
}
