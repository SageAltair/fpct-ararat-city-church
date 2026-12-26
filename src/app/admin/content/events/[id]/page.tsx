import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {requireSession,hasPermission} from "@/lib/auth/guards";
import {getEvent} from "@/modules/events/infrastructure/repository";
import {countEventRegistrations,listEventRegistrations} from "@/modules/events/infrastructure/registration-queries";
import RegistrationRoster from "./RegistrationRoster";
import WaitlistManager from "./WaitlistManager";
import AdminText from "@/app/admin/AdminText";

export default async function EventRegistrationsPage({params}:{params:Promise<{id:string}>}) {
 const s=await requireSession();
 if(!(await hasPermission(s.user.id,"events",["manage_registrations"])))redirect("/admin");
 const {id}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(id))notFound();
 const event=await getEvent(id);
 if(!event)notFound();
 const [registrations,total]=await Promise.all([listEventRegistrations(id),countEventRegistrations(id)]);
 return <main className="min-h-screen bg-[var(--fpct-admin-workspace-page)] px-5 py-10 text-[var(--fpct-admin-workspace-text)] sm:px-8"><div className="mx-auto max-w-5xl">
  <Link href="/admin/content" className="text-xs text-[var(--fpct-admin-workspace-back-link)]"><AdminText sw="Matukio, mahubiri na midia" en="Events, sermons and media"/></Link>
  <p className="mt-8 text-[10px] uppercase tracking-[.2em] text-[var(--fpct-admin-workspace-accent)]">{event.event_number} · {event.status}</p>
  <h1 className="mt-2 font-serif text-4xl">{event.title}</h1>
  <p className="mt-2 text-sm text-[var(--fpct-admin-workspace-muted)]">{new Date(event.starts_at).toLocaleString("en-GB")} · {event.location||<AdminText sw="Mahali patatangazwa" en="Location to be announced"/>}</p>
  <RegistrationRoster eventId={id} initial={registrations} total={total}/>
  <WaitlistManager eventId={id}/>
 </div></main>;
}
