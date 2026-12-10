"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormHTMLAttributes,
  type ReactNode,
} from "react";
import type {
  ActionState,
  DashboardFormAction,
} from "@/lib/action-state";
import type { ActionResult } from "@/lib/action-state";

type ActionFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, "action"> & {
  action: DashboardFormAction;
  children: ReactNode;
  onSuccess?: () => void;
};

export function ActionForm({
  action,
  children,
  onSuccess,
  ...formProps
}: ActionFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [, formAction, isPending] = useActionState(
    async (previousState: ActionState, formData: FormData) => {
      const result = await action(previousState, formData);
      if (result.status === "success") {
        onSuccess?.();
        const submittedForm = formRef.current;
        const details = submittedForm?.closest("details");
        const record = submittedForm?.closest<HTMLElement>(
          "[data-record-key]",
        );
        const recordKey = record?.dataset.recordKey;
        if (details instanceof HTMLDetailsElement) {
          details.open = false;
        }
        window.requestAnimationFrame(() => {
          const currentRecord =
            formRef.current?.closest<HTMLElement>("[data-record-key]") ??
            (recordKey
              ? document.querySelector<HTMLElement>(
                  `[data-record-key="${recordKey}"]`,
                )
              : record);
          if (currentRecord?.isConnected) {
            currentRecord.scrollIntoView({
              behavior: "smooth",
              block: "nearest",
            });
          }
        });
      }
      window.dispatchEvent(
        new CustomEvent("stayledger:form-feedback", { detail: result }),
      );
      return result;
    },
    null,
  );

  return (
    <form {...formProps} action={formAction} ref={formRef}>
      {children}
      {isPending && (
        <p className="form-feedback pending" role="status" aria-live="polite">
          Saving…
        </p>
      )}
    </form>
  );
}

function isActionResult(value: unknown): value is ActionResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    "status" in value &&
    "message" in value &&
    (value.status === "success" || value.status === "error") &&
    typeof value.message === "string"
  );
}

export function ActionFeedbackNotice() {
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  useEffect(() => {
    function handleFeedback(event: Event) {
      if (event instanceof CustomEvent && isActionResult(event.detail)) {
        setFeedback(event.detail);
      }
    }

    window.addEventListener("stayledger:form-feedback", handleFeedback);
    return () =>
      window.removeEventListener("stayledger:form-feedback", handleFeedback);
  }, []);

  if (!feedback) {
    return null;
  }

  return (
    <div
      className={`action-feedback ${feedback.status}`}
      role={feedback.status === "error" ? "alert" : "status"}
      aria-live={feedback.status === "error" ? "assertive" : "polite"}
    >
      <span>{feedback.message}</span>
      <button
        type="button"
        className="feedback-dismiss"
        onClick={() => setFeedback(null)}
      >
        Dismiss
      </button>
    </div>
  );
}
