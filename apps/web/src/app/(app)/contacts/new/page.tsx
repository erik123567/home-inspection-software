import { getContext } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { ContactForm } from "@/components/contact-form";

export const metadata = { title: "Add contact" };

export default async function NewContact({ searchParams }: PageProps<"/contacts/new">) {
  const sp = await searchParams;
  const { supabase } = await getContext();
  const { data: agencies } = await supabase.from("agencies").select("id, name").order("name");
  return (
    <>
      <PageHeader title="Add contact" />
      <Card><ContactForm agencies={agencies ?? []} defaultType={typeof sp.type === "string" ? sp.type : undefined} /></Card>
    </>
  );
}
