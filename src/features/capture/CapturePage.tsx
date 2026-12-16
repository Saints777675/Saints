import { PublicFrame } from "@/components/layout/PublicFrame";
import { CaptureContact } from "./CaptureContact";
import { whatsappHref, type CaptureContent } from "./contracts";
import styles from "./capture.module.css";

export function CapturePage({ profile, slug }: { profile: CaptureContent; slug?: string }) {
  const href = whatsappHref(profile.whatsapp_number, profile.whatsapp_message);
  const sections = [
    ["Serviços", profile.services], ["Horários", profile.hours], ["Localização", profile.location],
  ].filter(([, value]) => value);
  return <div className={styles.capture}>
    <PublicFrame title={profile.business_name} as={slug ? "main" : "section"}>
      <div className={styles.contact}>
        {slug ? <CaptureContact key={slug} slug={slug} href={href}/>
          : href && <a className="button" href={href} target="_blank" rel="noopener noreferrer">Conversar no WhatsApp</a>}
      </div>
      {sections.map(([title, value]) => <section key={title} className={styles.details}>
        <h2>{title}</h2><p>{value}</p>
      </section>)}
    </PublicFrame>
  </div>;
}
