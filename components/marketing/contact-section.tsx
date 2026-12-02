import { Mail, Phone, MapPin, Clock } from "lucide-react";
import { MessageForm } from "./message-form";

export function ContactSection({
  heading,
  email,
  phone,
  addr,
  hours,
}: {
  heading: string;
  email: string;
  phone: string;
  addr: string;
  hours: string;
}) {
  return (
    <section id="contact" className="mx-auto max-w-6xl px-4 py-16">
      <p className="text-sm font-semibold text-jnl-accent">Get in touch</p>
      <h2 className="mt-2 text-2xl font-semibold">{heading}</h2>
      <p className="mt-2 text-jnl-muted">Tell us what you need and we&apos;ll respond promptly.</p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <div className="rounded-lg border border-jnl-line p-6">
          <h3 className="font-semibold">Reach us</h3>
          <ul className="mt-4 space-y-3 text-sm text-jnl-muted">
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4" /> {email}
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4" /> {phone}
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4" /> {addr}
            </li>
            <li className="flex items-center gap-2">
              <Clock className="h-4 w-4" /> {hours}
            </li>
          </ul>
        </div>
        <div className="rounded-lg border border-jnl-line p-6">
          <MessageForm />
        </div>
      </div>
    </section>
  );
}