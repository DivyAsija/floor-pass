"use client";
import { useEffect, useState } from "react";
import { Download, Star } from "lucide-react";
import { clock, day, headlinersOf, type Pass } from "@/lib/lineup";
import { downloadPassPdf, generatePassQr, passQrPayload } from "./pass-qr";

export function PassCard({
  pass,
  showFullGuestDetails = false,
  showDownload = true,
}: {
  pass: Pass;
  showFullGuestDetails?: boolean;
  showDownload?: boolean;
}) {
  const { pass: code, party: p, guests, cancelled } = pass;
  const [qrUrl, setQrUrl] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const headliners = headlinersOf(p);

  useEffect(() => {
    let active = true;
    generatePassQr(passQrPayload(pass), 260)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl("");
      });
    return () => {
      active = false;
    };
  }, [code]);

  async function onDownload() {
    if (downloading) return;
    setDownloading(true);
    setPdfError("");
    try {
      await downloadPassPdf(pass, { showFullGuestDetails });
    } catch {
      setPdfError("Could not generate PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="pass-card-block">
      <div className={"pass-body " + (cancelled ? "cancelled" : "")}>
        <div className="row-between">
          <img alt="Floor Pass" src="/fp.svg" />
          <b>{cancelled ? "Cancelled" : p.sample ? "Sample only" : "Guest list"}</b>
        </div>
        <h3>{p.title}</h3>
        <p>
          {day(p, true)} · {clock(p.time)} IST
        </p>
        <p>{p.venue}</p>
        {headliners.length > 0 && (
          <p className="pass-headliner">
            <Star size={12} fill="currentColor" />
            <span>Headliner: {headliners.map((a) => a.name).join(", ")}</span>
          </p>
        )}
        <div className="admit">
          <strong>
            {guests.length} {guests.length > 1 ? "guests" : "guest"}
          </strong>
          {showFullGuestDetails ? (
            <div className="pass-guest-table-wrap">
              <table className="pass-guest-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Mobile</th>
                    <th>Age</th>
                    <th>Gender</th>
                  </tr>
                </thead>
                <tbody>
                  {guests.map((g, i) => (
                    <tr key={i}>
                      <td>{g.name}</td>
                      <td className="mono-cell">{g.phone}</td>
                      <td>{g.age}</td>
                      <td>{g.gender}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            guests.map((g, i) => (
              <div key={i}>
                {g.name} <span>{g.phone}</span>
              </div>
            ))
          )}
        </div>
        <div className="stub stub-qr">
          <div className="qr-box">
            {qrUrl ? (
              <img src={qrUrl} alt={`QR code for ${code}`} />
            ) : (
              <span className="qr-loading">QR</span>
            )}
          </div>
          <div className="stub-meta">
            <span className="pass-code">{code}</span>
            <span>
              {p.age}+ · Arrive by {clock(p.until)} IST
            </span>
            <span className="qr-hint">
              {cancelled
                ? "Cancelled — not valid for entry"
                : p.sample
                  ? "Sample QR for testing only"
                  : "Scan at door with photo ID"}
            </span>
          </div>
        </div>
      </div>
      {showDownload && (
        <div className="pass-download-row">
          <button
            type="button"
            className="outline pdf-btn"
            disabled={downloading}
            onClick={onDownload}
          >
            <Download size={16} />
            {downloading ? "Preparing PDF…" : "Download PDF"}
          </button>
          {pdfError && <small className="error">{pdfError}</small>}
        </div>
      )}
    </div>
  );
}
