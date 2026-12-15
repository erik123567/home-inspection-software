import { logoUrl } from "@/lib/branding";
import { agentForBooking } from "./actions";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { BookingWizard } from "./booking-wizard";
import { EmbedHeight } from "./embed-height";

export async function generateMetadata({ params }: PageProps<"/book/[slug]">) {
  const { slug } = await params;
  const { data } = await createAdminClient().from("companies").select("name").eq("slug", slug).maybeSingle();
  return { title: data ? `Book an inspection with ${data.name}` : "Book an inspection" };
}

export default async function BookPage({ params, searchParams }: PageProps<"/book/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const embed = sp.embed === "1";
  const agentToken = typeof sp.agent === "string" ? sp.agent : undefined;
  const initialAgent = agentToken ? await agentForBooking(slug, agentToken) : null;
  const db = createAdminClient();
  const { data: company } = await db.from("companies").select("id, name, phone, email, state_code, timezone, booking_enabled, logo_path").eq("slug", slug).maybeSingle();
  if (!company || !company.booking_enabled) notFound();
  const { data: services } = await db.from("services").select("id, name, description, kind, base_price_cents")
    .eq("company_id", company.id).eq("is_active", true).eq("show_online", true).order("kind").order("sort_order");

  return (
    <main className={embed ? "mx-auto max-w-3xl p-2" : "mx-auto max-w-3xl p-4 sm:p-8"}>
      {embed && <EmbedHeight />}
      <header className={embed ? "mb-4" : "mb-6"}>
        {company.logo_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl(company.logo_path)!} alt="" className="mb-3 h-12 max-w-56 object-contain" />
        )}
        <h1 className="text-2xl font-semibold">{company.name}</h1>
        <p className="text-sm text-slate-500">Book a home inspection online. {company.phone && <>Questions? Call <a className="underline" href={`tel:${company.phone}`}>{company.phone}</a>.</>}</p>
      </header>
      <BookingWizard initialAgent={initialAgent} agentToken={initialAgent ? agentToken : undefined}
        initialPromo={typeof sp.code === "string" ? sp.code : undefined} slug={slug} services={services ?? []} defaultState={company.state_code ?? "MD"} timeZone={company.timezone} />
    </main>
  );
}
