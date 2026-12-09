import { Link } from 'react-router-dom';

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl py-10">
      <Link to="/" className="text-xs font-semibold text-muted hover:text-cream">
        ← Back home
      </Link>
      <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.22em] text-sos">Trust & safety</p>
      <h1 className="mt-2 text-4xl font-black">Privacy, data and emergency limits</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        CampusSOS is a campus response coordination tool. It is not a replacement for emergency
        services. If there is immediate danger to life, call <a className="text-red-300 font-bold" href="tel:112">112</a> first.
      </p>

      <div className="mt-8 space-y-5">
        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-black">What we collect</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>• The selected QR zone, emergency type, optional note and language.</li>
            <li>• A salted hash of the reporter IP and a random browser client ID for abuse prevention.</li>
            <li>• A random incident capability token, stored only as a SHA-256 hash.</li>
            <li>• A volunteer's last known location, only while they are on duty.</li>
            <li>• Alert assignments, response timestamps, kit status and escalation SMS records.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-black">How location is shared</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            The reporter's exact GPS is never stored — only the building, floor and zone from the QR
            code. Volunteer coordinates are visible to campus security and are used to match the
            nearest responders. Coordinates are cleared when a volunteer goes off duty and after 24
            hours without a heartbeat. There is no location-history table.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-black">Retention</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>• Resolved or cancelled incidents: deleted after 30 days.</li>
            <li>• Volunteer last-known location: cleared on off-duty or after 24 hours.</li>
            <li>• Inactive reporter stats: deleted after 180 days.</li>
            <li>• Escalation SMS records are deleted with their incident.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-black">Abuse and false alarms</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Reports are rate-limited per reporter and deduplicated per zone for two minutes.
            Repeated false alarms can temporarily block a reporter until campus security reviews the
            case. Every incident has an audit trail.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-black">Important limitation</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Volunteer ETAs are estimates based on straight-line distance and floor changes, not live
            indoor routing. A volunteer accepting an alert does not guarantee arrival. Campus
            security and the ambulance must still be contacted for serious emergencies.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-black">Contact</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            For data requests or removal, contact the campus security administrator. For an active
            emergency, always call <a className="text-red-300 font-bold" href="tel:112">112</a> or
            campus security directly.
          </p>
        </section>
      </div>
    </div>
  );
}
