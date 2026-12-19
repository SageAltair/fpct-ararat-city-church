"use client";

import { useState } from "react";

export default function EventRegistrationButton({ eventId, english, registered }: { eventId: string; english: boolean; registered: boolean }) {
  const [done, setDone] = useState(registered);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function register() {
    if (busy || done) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/member/events/" + eventId + "/registrations", { method: "POST" });
      const body = await response.json();
      if (response.ok) {
        setDone(true);
        setMessage(english ? "Registration confirmed." : "Usajili umethibitishwa.");
      } else if (body.error === "ALREADY_REGISTERED") {
        setDone(true);
        setMessage(english ? "You are already registered." : "Tayari umejisajili.");
      } else if (body.error === "EVENT_FULL") {
        setMessage(english ? "This event is full." : "Nafasi za tukio hili zimejaa.");
      } else if (body.error === "REGISTRATION_CLOSED") {
        setMessage(english ? "Registration is closed." : "Usajili umefungwa.");
      } else if (body.error === "MEMBER_PROFILE_REQUIRED") {
        setMessage(english ? "Your active member profile is not linked. Contact the church office." : "Wasifu wako wa mshirika haujaunganishwa. Wasiliana na ofisi ya kanisa.");
      } else {
        setMessage(english ? "Could not complete registration. Try again." : "Usajili haujakamilika. Jaribu tena.");
      }
    } catch {
      setMessage(english ? "Connection error. Try again." : "Hitilafu ya muunganisho. Jaribu tena.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="mt-4">
    <button type="button" onClick={register} disabled={busy || done} className="rounded-full bg-[#173d30] px-5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
      {busy ? (english ? "Registering..." : "Inasajili...") : done ? (english ? "Registered" : "Umejisajili") : (english ? "Register for this event" : "Jisajili kwenye tukio")}
    </button>
    {message && <p role="status" className="mt-2 text-xs text-[#6c766e]">{message}</p>}
  </div>;
}
