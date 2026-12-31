"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type FormStatus = { type: "success" | "error"; message: string } | null;

export function InquiryForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<FormStatus>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const selectedVehicle = searchParams.get("vehicle");
    const selectedInterest = searchParams.get("interest");

    if (selectedVehicle) {
      const messageField = formRef.current?.querySelector<HTMLTextAreaElement>('textarea[name="message"]');
      if (messageField && !messageField.value.trim()) {
        messageField.value = "I am interested in the " + selectedVehicle +
          ". Please share its availability, price and further details.";
      }
    }

    if (selectedInterest) {
      const interestField = formRef.current?.querySelector<HTMLSelectElement>('select[name="interest"]');
      const isAllowed = interestField && Array.from(interestField.options)
        .some((option) => option.value === selectedInterest || option.text === selectedInterest);
      if (interestField && isAllowed) interestField.value = selectedInterest;
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    setIsSubmitting(true);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = {
      fullName: String(formData.get("fullName") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      interest: String(formData.get("interest") || "General enquiry"),
      message: String(formData.get("message") || "").trim(),
      consent: formData.get("consent") === "on",
      source: "homepage",
    };

    try {
      const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
      const response = await fetch(apiBase + "/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => ({}))) as { message?: string };

      if (!response.ok) {
        throw new Error(result.message || "We could not send your enquiry. Please try again.");
      }

      form.reset();
      setStatus({ type: "success", message: "Thank you. Your enquiry has been received." });
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form ref={formRef} className="inquiry-form" onSubmit={handleSubmit} aria-busy={isSubmitting}>
      <fieldset className="inquiry-form-fields" disabled={isSubmitting}>
      <div className="form-grid">
        <label>
          <span>Your name</span>
          <input id="inquiry-full-name" name="fullName" type="text" autoComplete="name" placeholder="Full name" minLength={2} maxLength={120} required />
        </label>
        <label>
          <span>Email address</span>
          <input id="inquiry-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} required />
        </label>
        <label>
          <span>Phone number</span>
          <input id="inquiry-phone" name="phone" type="tel" autoComplete="tel" placeholder="+250 ..." maxLength={40} required />
        </label>
        <label>
          <span>I&apos;m interested in</span>
          <select id="inquiry-interest" name="interest" defaultValue="Vehicle purchase">
            <option>Vehicle purchase</option>
            <option>Book a test drive</option>
            <option>Vehicle servicing</option>
            <option>Genuine parts</option>
            <option>Financing enquiry</option>
            <option>General enquiry</option>
          </select>
        </label>
        <label className="form-message">
          <span>How can we help?</span>
          <textarea id="inquiry-message" name="message" placeholder="Tell us a little about what you need..." rows={4} maxLength={2000} required />
        </label>
      </div>
      <label className="consent-label">
        <input id="inquiry-consent" type="checkbox" name="consent" required />
        <span>I agree that AutoNation Rwanda may contact me about this enquiry.</span>
      </label>
      <div className="form-submit-row">
        <p>Your details are used to respond to your enquiry.</p>
        <button className="button button-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Sending..." : "Send enquiry"} <span aria-hidden="true">↗</span>
        </button>
      </div>
      </fieldset>
      {status && <p className={`form-status ${status.type}`} role={status.type === "error" ? "alert" : "status"} aria-live={status.type === "error" ? "assertive" : "polite"}>{status.message}</p>}
    </form>
  );
}
