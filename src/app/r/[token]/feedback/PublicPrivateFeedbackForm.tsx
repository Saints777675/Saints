"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/controls";
import { privateFeedbackCategories } from "@/features/reviews/validation";

export function PublicPrivateFeedbackForm({
  token,
  initiallySubmitted,
}: {
  token: string;
  initiallySubmitted: boolean;
}) {
  const categoryId = useId();
  const messageId = useId();
  const [submitted, setSubmitted] = useState(initiallySubmitted);
  const [category, setCategory] = useState<string>(privateFeedbackCategories[0]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setFeedback("");
    try {
      const response = await fetch(`/api/v1/public/reviews/${token}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, message }),
      });
      const payload = (await response.json()) as { data?: { saved?: boolean }; error?: { message?: string } };
      if (!response.ok) {
        throw new Error(payload.error?.message || "Não foi possível registrar seu comentário agora.");
      }
      setSubmitted(true);
      setMessage("");
      setFeedback("Comentário privado enviado diretamente para a equipe.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Não foi possível registrar seu comentário agora.");
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <section className="sa-card" aria-label="Feedback privado enviado">
        <h2>Feedback privado registrado</h2>
        <p role="status">
          {feedback || "Seu comentário privado já foi encaminhado para a equipe."}
        </p>
        <p>
          O link acima para avaliar publicamente no Google continua disponível sempre que você quiser.
        </p>
      </section>
    );
  }

  return (
    <section className="sa-card" aria-label="Comentário privado opcional">
      <h2>Ou envie um comentário reservado para a equipe</h2>
      <p>
        Esta opção é separada e opcional. Ela chega apenas para a empresa e não interfere no seu acesso à avaliação pública no Google.
      </p>
      <form className="sa-form" onSubmit={event => void submit(event)}>
        <div>
          <label htmlFor={categoryId}>Assunto</label>
          <select
            id={categoryId}
            className="sa-input"
            value={category}
            onChange={event => setCategory(event.currentTarget.value)}
            disabled={pending}
          >
            {privateFeedbackCategories.map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={messageId}>Comentário</label>
          <textarea
            id={messageId}
            required
            minLength={10}
            maxLength={1000}
            value={message}
            onChange={event => setMessage(event.currentTarget.value)}
            disabled={pending}
            placeholder="Conte como foi sua experiência ou o que podemos melhorar (mínimo de 10 caracteres)."
          />
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Enviando…" : "Enviar comentário privado"}
        </Button>
        {feedback && <p role="alert">{feedback}</p>}
      </form>
    </section>
  );
}
