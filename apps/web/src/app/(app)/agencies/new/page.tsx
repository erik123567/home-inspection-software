import { Card, PageHeader } from "@/components/ui";
import { AgencyForm } from "@/components/agency-form";

export const metadata = { title: "Add agency" };
export default function NewAgency() {
  return (<><PageHeader title="Add agency" /><Card><AgencyForm /></Card></>);
}
