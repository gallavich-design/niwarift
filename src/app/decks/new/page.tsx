import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { NewDeckForm } from "./NewDeckForm";
import { requireUser } from "@/lib/currentUser";

export const metadata = { title: "New deck" };

export const dynamic = "force-dynamic";

export default async function NewDeckPage() {
  await requireUser("/decks/new");
  return (
    <div className="mx-auto max-w-[760px] px-4 py-6 md:px-8 md:py-8">
      <Link href="/decks" className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> Decks
      </Link>
      <PageHeader title="New deck" />
      <NewDeckForm />
    </div>
  );
}
