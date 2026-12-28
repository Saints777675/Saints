"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Camera, ChevronDown, ChevronUp, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/controls";
import {
  ATTENDANCE_PHOTO_ALLOWED_MIME_TYPES,
  ATTENDANCE_PHOTO_MAX_BYTES,
  ATTENDANCE_PHOTO_MAX_PER_PHASE,
  attendancePhotoPhaseLabels,
  attendancePhotoPhases,
  type AttendancePhotoMimeType,
  type AttendancePhotoPhase,
  type DeleteAttendancePhotoResult,
  type StudioAttendancePhoto,
  type StudioServiceAttendance,
  type UpdateAttendanceChecklistResult,
  type UploadAttendancePhotoResult,
} from "./studio-today-contract";

type StudioAttendanceChecklistProps = {
  organizationId: string;
  attendance: StudioServiceAttendance;
  canWrite: boolean;
  onAttendanceChange: (updated: StudioServiceAttendance) => void;
};

function formatFileSizePtBr(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function isAllowedMimeType(mime: string): mime is AttendancePhotoMimeType {
  const normalized = mime.split(";")[0].trim().toLowerCase();
  return ATTENDANCE_PHOTO_ALLOWED_MIME_TYPES.includes(normalized as AttendancePhotoMimeType);
}

export function StudioAttendanceChecklist({
  organizationId,
  attendance,
  canWrite,
  onAttendanceChange,
}: StudioAttendanceChecklistProps) {
  const syncKey = `${attendance.id}:${attendance.revision}`;
  const [lastSyncKey, setLastSyncKey] = useState(syncKey);
  const [expanded, setExpanded] = useState(false);
  const [damageNotes, setDamageNotes] = useState(attendance.pre_existing_damage_notes ?? "");
  const [promoConsent, setPromoConsent] = useState(Boolean(attendance.promo_consent));
  const [uploadingPhase, setUploadingPhase] = useState<AttendancePhotoPhase | null>(null);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const panelId = useId();
  const damageNotesId = useId();
  const entradaInputId = useId();
  const entregaInputId = useId();

  if (syncKey !== lastSyncKey) {
    const sameAttendance = lastSyncKey.startsWith(`${attendance.id}:`);
    setLastSyncKey(syncKey);
    setDamageNotes(attendance.pre_existing_damage_notes ?? "");
    setPromoConsent(Boolean(attendance.promo_consent));
    if (!sameAttendance) {
      setStatusMessage("");
      setErrorMessage("");
    }
  }

  const photos = attendance.photos ?? [];
  const totalPhotos = photos.length;
  const photosByPhase: Record<AttendancePhotoPhase, StudioAttendancePhoto[]> = {
    entrada: photos.filter(photo => photo.phase === "entrada"),
    entrega: photos.filter(photo => photo.phase === "entrega"),
  };

  const isBusy = uploadingPhase !== null || deletingPhotoId !== null || savingChecklist;

  async function handleFileSelect(
    phase: AttendancePhotoPhase,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !canWrite || isBusy) {
      input.value = "";
      return;
    }

    setErrorMessage("");
    setStatusMessage("");

    if (!file.type || !isAllowedMimeType(file.type)) {
      setErrorMessage("Envie apenas imagens JPEG, PNG ou WebP.");
      input.value = "";
      return;
    }

    if (file.size < 1) {
      setErrorMessage("O arquivo selecionado está vazio.");
      input.value = "";
      return;
    }

    if (file.size > ATTENDANCE_PHOTO_MAX_BYTES) {
      setErrorMessage("A foto excede o limite de 5 MB.");
      input.value = "";
      return;
    }

    if (photosByPhase[phase].length >= ATTENDANCE_PHOTO_MAX_PER_PHASE) {
      setErrorMessage("Limite de 6 fotos por etapa atingido neste atendimento.");
      input.value = "";
      return;
    }

    setUploadingPhase(phase);
    try {
      const formData = new FormData();
      formData.set("phase", phase);
      formData.set("file", file);

      const response = await fetch(
        `/api/v1/organizations/${organizationId}/today/${attendance.id}/photos`,
        {
          method: "POST",
          cache: "no-store",
          body: formData,
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        data?: UploadAttendancePhotoResult;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data?.attendance) {
        setErrorMessage(
          payload.error?.message ?? "Não foi possível enviar a foto para o checklist.",
        );
        return;
      }

      onAttendanceChange(payload.data.attendance);
      setStatusMessage(
        `Foto de ${attendancePhotoPhaseLabels[phase].toLowerCase()} adicionada ao checklist.`,
      );
    } catch {
      setErrorMessage("Não foi possível enviar a foto. Verifique sua conexão.");
    } finally {
      setUploadingPhase(null);
      input.value = "";
    }
  }

  async function handleDeletePhoto(photo: StudioAttendancePhoto) {
    if (!canWrite || isBusy) return;
    setDeletingPhotoId(photo.id);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/today/${attendance.id}/photos/${photo.id}`,
        {
          method: "DELETE",
          cache: "no-store",
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        data?: DeleteAttendancePhotoResult;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data?.attendance) {
        setErrorMessage(
          payload.error?.message ?? "Não foi possível remover a foto do checklist.",
        );
        return;
      }

      onAttendanceChange(payload.data.attendance);
      setStatusMessage("Foto removida do checklist.");
    } catch {
      setErrorMessage("Não foi possível remover a foto. Verifique sua conexão.");
    } finally {
      setDeletingPhotoId(null);
    }
  }

  async function handleSaveChecklist() {
    if (!canWrite || isBusy) return;
    setSavingChecklist(true);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/today/${attendance.id}/checklist`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            expected_revision: attendance.revision,
            pre_existing_damage_notes: damageNotes.trim(),
            promo_consent: promoConsent,
          }),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        data?: UpdateAttendanceChecklistResult;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data?.attendance) {
        if (response.status === 409) {
          setErrorMessage(
            "Este atendimento foi atualizado recentemente. Atualize a tela para continuar.",
          );
        } else {
          setErrorMessage(
            payload.error?.message ?? "Não foi possível salvar o checklist do atendimento.",
          );
        }
        return;
      }

      onAttendanceChange(payload.data.attendance);
      setStatusMessage("Checklist atualizado.");
    } catch {
      setErrorMessage("Não foi possível salvar o checklist. Verifique sua conexão.");
    } finally {
      setSavingChecklist(false);
    }
  }

  const summaryBadge =
    totalPhotos === 0
      ? "0 fotos"
      : totalPhotos === 1
        ? "1 foto"
        : `${totalPhotos} fotos`;

  return (
    <section className="today-checklist" aria-label={`Checklist fotográfico do atendimento ${attendance.id}`}>
      <button
        type="button"
        className="today-checklist-toggle"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded(current => !current)}
      >
        <span className="today-checklist-toggle-main">
          <Camera size={15} aria-hidden="true" />
          <span>Checklist fotográfico</span>
        </span>
        <span className="today-checklist-toggle-meta">
          <span className="today-checklist-count">
            {summaryBadge}
            {attendance.promo_consent ? " · Divulgação OK" : ""}
          </span>
          {expanded ? (
            <ChevronUp size={15} aria-hidden="true" />
          ) : (
            <ChevronDown size={15} aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded && (
        <div id={panelId} className="today-checklist-body">
          {errorMessage && (
            <p role="alert" className="today-banner">
              {errorMessage}
            </p>
          )}
          {statusMessage && (
            <p role="status" className="today-banner">
              {statusMessage}
            </p>
          )}

          {attendancePhotoPhases.map(phase => {
            const phasePhotos = photosByPhase[phase];
            const inputId = phase === "entrada" ? entradaInputId : entregaInputId;
            const atLimit = phasePhotos.length >= ATTENDANCE_PHOTO_MAX_PER_PHASE;
            const uploadingThis = uploadingPhase === phase;
            const phaseLabel =
              phase === "entrada" ? "Fotos de entrada" : "Fotos de entrega";
            const addButtonLabel =
              phase === "entrada"
                ? "Adicionar foto de entrada"
                : "Adicionar foto de entrega";

            return (
              <div key={phase} className="today-checklist-phase">
                <div className="today-checklist-phase-head">
                  <h4>{phaseLabel}</h4>
                  <span className="today-checklist-phase-count">
                    {phasePhotos.length}/{ATTENDANCE_PHOTO_MAX_PER_PHASE}
                  </span>
                </div>

                {phasePhotos.length === 0 ? (
                  <p className="today-checklist-empty">
                    Nenhuma foto de {attendancePhotoPhaseLabels[phase].toLowerCase()} registrada.
                  </p>
                ) : (
                  <ul className="today-checklist-photo-grid">
                    {phasePhotos.map(photo => {
                      const deletingThis = deletingPhotoId === photo.id;
                      return (
                        <li key={photo.id} className="today-checklist-photo-card">
                          {photo.url ? (
                            <div className="today-checklist-thumb-wrap">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={photo.url}
                                alt={`${phaseLabel}: ${photo.file_name}`}
                                className="today-checklist-thumb"
                                loading="lazy"
                              />
                            </div>
                          ) : null}
                          <div className="today-checklist-photo-meta">
                            <span className="today-checklist-photo-name" title={photo.file_name}>
                              {photo.file_name}
                            </span>
                            <span className="today-checklist-photo-size">
                              {formatFileSizePtBr(photo.size_bytes)}
                            </span>
                          </div>
                          {canWrite && (
                            <Button
                              variant="secondary"
                              className="today-checklist-remove-btn"
                              disabled={isBusy}
                              onClick={() => void handleDeletePhoto(photo)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              {deletingThis ? "Removendo…" : "Remover"}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {canWrite && (
                  <div className="today-checklist-upload-row">
                    <input
                      id={inputId}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="today-checklist-file-input"
                      disabled={isBusy || atLimit}
                      onChange={event => void handleFileSelect(phase, event)}
                    />
                    <label
                      htmlFor={inputId}
                      className="button secondary today-checklist-upload-label"
                      aria-disabled={isBusy || atLimit ? "true" : undefined}
                      data-disabled={isBusy || atLimit ? "true" : undefined}
                    >
                      <Upload size={14} aria-hidden="true" />
                      {uploadingThis ? "Enviando foto…" : addButtonLabel}
                    </label>
                    <span className="today-checklist-upload-hint">
                      JPEG, PNG ou WebP · até 5 MB
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {canWrite ? (
            <>
              <div className="today-checklist-field">
                <label htmlFor={damageNotesId}>Avarias pré-existentes</label>
                <textarea
                  id={damageNotesId}
                  value={damageNotes}
                  onChange={event => setDamageNotes(event.target.value)}
                  maxLength={1200}
                  rows={3}
                  disabled={isBusy}
                  placeholder="Registre riscos, amassados ou marcas observadas na entrada do veículo."
                />
              </div>

              <label className="checkbox today-checklist-consent">
                <input
                  type="checkbox"
                  checked={promoConsent}
                  disabled={isBusy}
                  onChange={event => setPromoConsent(event.target.checked)}
                />
                <span>Cliente autorizou uso das fotos para divulgação do estúdio</span>
              </label>

              <div className="today-checklist-actions">
                <Button
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => void handleSaveChecklist()}
                >
                  {savingChecklist ? "Salvando checklist…" : "Salvar checklist"}
                </Button>
              </div>
            </>
          ) : (
            <div className="today-checklist-readonly">
              <div className="today-checklist-readonly-item">
                <span className="today-checklist-readonly-label">Avarias pré-existentes</span>
                <p>
                  {attendance.pre_existing_damage_notes.trim() ||
                    "Nenhuma avaria pré-existente registrada."}
                </p>
              </div>
              <div className="today-checklist-readonly-item">
                <span className="today-checklist-readonly-label">Divulgação do estúdio</span>
                <p>
                  {attendance.promo_consent
                    ? "Cliente autorizou uso das fotos para divulgação do estúdio."
                    : "Uso das fotos para divulgação não autorizado."}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
