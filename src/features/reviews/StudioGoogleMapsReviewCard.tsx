"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy, ExternalLink, MapPin, MessageCircle } from "lucide-react";
import {
  buildGoogleMapsReviewMessage,
  buildGoogleMapsWhatsAppUrl,
  resolveStudioGoogleMapsReviewUrl,
} from "./google-maps-link";
import type { StudioEstablishmentProfile } from "@/server/modules/organizations/studio-profile";

type Props = {
  initialProfile: StudioEstablishmentProfile;
  clientName?: string;
  clientPhone?: string;
};

export function StudioGoogleMapsReviewCard({ initialProfile, clientName, clientPhone }: Props) {
  const [profile, setProfile] = useState(initialProfile);
  const [generated, setGenerated] = useState(Boolean(initialProfile.recommendedUrl));
  const [editing, setEditing] = useState(!initialProfile.recommendedUrl);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const [studioName, setStudioName] = useState(initialProfile.studioName);
  const [address, setAddress] = useState(initialProfile.address);
  const [location, setLocation] = useState(initialProfile.location);
  const [whatsapp, setWhatsapp] = useState(initialProfile.whatsapp);

  const resolved = resolveStudioGoogleMapsReviewUrl({
    studioName: profile.studioName,
    address: profile.address,
    location: profile.location,
    directReviewUrl: profile.directReviewUrl,
  });
  const activeLink = resolved.recommendedUrl ?? "";

  const [targetPhone, setTargetPhone] = useState(clientPhone ?? "");
  const [customMessage, setCustomMessage] = useState(() =>
    activeLink
      ? buildGoogleMapsReviewMessage({ studioName: profile.studioName, mapsUrl: activeLink, clientName })
      : "",
  );

  function refreshGeneratedLink(nextProfile: StudioEstablishmentProfile) {
    const nextResolved = resolveStudioGoogleMapsReviewUrl({
      studioName: nextProfile.studioName,
      address: nextProfile.address,
      location: nextProfile.location,
      directReviewUrl: nextProfile.directReviewUrl,
    });
    const nextUrl = nextResolved.recommendedUrl ?? "";
    setGenerated(Boolean(nextUrl));
    if (nextUrl) {
      setCustomMessage(
        buildGoogleMapsReviewMessage({
          studioName: nextProfile.studioName,
          mapsUrl: nextUrl,
          clientName,
        }),
      );
    }
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch(`/api/v1/organizations/${profile.organizationId}/studio-profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studioName: studioName.trim() || profile.studioName,
          address: address.trim(),
          location: location.trim(),
          whatsapp: whatsapp.trim(),
          directReviewUrl: profile.directReviewUrl,
        }),
      });
      const payload = (await response.json()) as {
        data?: StudioEstablishmentProfile;
        error?: { message?: string };
      };
      if (!response.ok || !payload.data) {
        setError(payload.error?.message ?? "Não foi possível salvar o endereço do estúdio.");
        return;
      }
      setProfile(payload.data);
      setStudioName(payload.data.studioName);
      setAddress(payload.data.address);
      setLocation(payload.data.location);
      setWhatsapp(payload.data.whatsapp);
      setEditing(false);
      refreshGeneratedLink(payload.data);
      setStatus("Endereço salvo e link do Google Maps gerado.");
    } catch {
      setError("Não foi possível salvar o endereço agora. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!activeLink) return;
    try {
      await navigator.clipboard.writeText(activeLink);
      setCopied(true);
      setStatus("Link do Google Maps copiado.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatus("Selecione e copie o link exibido acima.");
    }
  }

  const shareUrl = activeLink
    ? buildGoogleMapsWhatsAppUrl(
        targetPhone,
        customMessage || buildGoogleMapsReviewMessage({ studioName: profile.studioName, mapsUrl: activeLink, clientName }),
      )
    : null;

  return (
    <section className="sa-card studio-maps-card" aria-labelledby="studio-maps-heading">
      <div className="studio-maps-head">
        <div>
          <p className="overline">Avaliação no Google Maps</p>
          <h2 id="studio-maps-heading">Compartilhar link do Google Maps</h2>
          <p className="studio-maps-subtitle">
            Gere o link do endereço da sua estética automotiva para enviar aos clientes avaliarem no Google Maps.
          </p>
        </div>
        {activeLink && (
          <div className="sa-actions">
            <button
              type="button"
              className="button primary sa-compact-action"
              onClick={() => {
                refreshGeneratedLink(profile);
                setStatus("Link do Google Maps atualizado com o endereço do estúdio.");
              }}
            >
              <MapPin size={15} aria-hidden="true"/> Gerar link do Google Maps
            </button>
            {profile.canEdit && (
              <button
                type="button"
                className="button secondary sa-compact-action"
                onClick={() => setEditing(current => !current)}
              >
                {editing ? "Fechar edição" : "Editar endereço"}
              </button>
            )}
          </div>
        )}
      </div>

      {profile.fullLocation && !editing && (
        <p className="studio-maps-address">
          <strong>{profile.studioName}</strong> · {profile.fullLocation}
          {profile.whatsapp ? ` · WhatsApp: ${profile.whatsapp}` : ""}
        </p>
      )}

      {editing && profile.canEdit && (
        <form className="sa-form studio-maps-form" onSubmit={saveAddress}>
          <div className="studio-maps-fields">
            <label>
              Nome da estética automotiva
              <input
                className="sa-input"
                value={studioName}
                onChange={event => setStudioName(event.target.value)}
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            <label>
              Endereço completo
              <input
                className="sa-input"
                value={address}
                onChange={event => setAddress(event.target.value)}
                placeholder="Ex.: Av. Central, 1240"
                required
                minLength={3}
                maxLength={200}
              />
            </label>
            <label>
              Localização (bairro / cidade / UF)
              <input
                className="sa-input"
                value={location}
                onChange={event => setLocation(event.target.value)}
                placeholder="Ex.: Laranjeiras, Serra - ES"
                maxLength={120}
              />
            </label>
            <label>
              WhatsApp do estúdio
              <input
                className="sa-input"
                type="tel"
                value={whatsapp}
                onChange={event => setWhatsapp(event.target.value)}
                placeholder="Ex.: (27) 99999-0000"
                maxLength={40}
              />
            </label>
          </div>
          <div className="sa-actions">
            <button type="submit" className="button primary sa-compact-action" disabled={busy}>
              {busy ? "Salvando…" : "Salvar endereço e gerar link do Google Maps"}
            </button>
          </div>
        </form>
      )}

      {!activeLink && !profile.canEdit && (
        <p role="status">Peça ao dono do estúdio para cadastrar o endereço nas Configurações para gerar o link do Google Maps.</p>
      )}

      {activeLink && generated && !editing && (
        <div className="studio-maps-output">
          <div className="studio-maps-link-row">
            <input
              aria-label="Link do Google Maps da estética automotiva"
              className="sa-input studio-maps-link-input"
              value={activeLink}
              readOnly
              onFocus={event => event.currentTarget.select()}
            />
            <button type="button" className="button secondary sa-compact-action" onClick={() => void copyLink()}>
              {copied ? <Check size={15} aria-hidden="true"/> : <Copy size={15} aria-hidden="true"/>}
              {copied ? "Copiado" : "Copiar link"}
            </button>
            <a
              className="button secondary sa-compact-action"
              href={activeLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir no Google Maps <ExternalLink size={14} aria-hidden="true"/>
            </a>
          </div>

          <details className="studio-maps-share-box">
            <summary>Enviar convite de avaliação pelo WhatsApp</summary>
            <div className="sa-form studio-maps-share-form">
              <label>
                WhatsApp do cliente (opcional)
                <input
                  className="sa-input"
                  type="tel"
                  value={targetPhone}
                  onChange={event => setTargetPhone(event.target.value)}
                  placeholder="Ex.: (27) 99999-1111"
                  maxLength={40}
                />
              </label>
              <label>
                Mensagem editável
                <textarea
                  className="sa-input"
                  rows={3}
                  value={customMessage}
                  onChange={event => setCustomMessage(event.target.value)}
                  maxLength={600}
                />
              </label>
              {shareUrl && (
                <div className="sa-actions">
                  <a
                    className="button primary sa-compact-action"
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle size={15} aria-hidden="true"/> Compartilhar no WhatsApp
                  </a>
                </div>
              )}
            </div>
          </details>
        </div>
      )}

      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
