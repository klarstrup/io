import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mt-4 self-center rounded-xl bg-white px-4 py-2 text-sm">
      There’s nothing here, but there’s always{" "}
      <Link href="/diary" className="font-semibold underline">
        the diary
      </Link>
    </div>
  );
}
