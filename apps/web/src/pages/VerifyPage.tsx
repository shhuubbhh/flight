import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Download, ExternalLink, ShieldCheck, AlertTriangle, Search } from "lucide-react";
import type { Hex } from "viem";
import type { VerificationBundle } from "@flight404/game-types";
import { verifyFlightOutcome, type IndependentVerificationReport } from "@flight404/randomness";
import { normalizeCapacityForRandomness, shortenHash } from "@flight404/shared";
import { API_URL } from "../multiplayer/socketClient";
import { useGameStore } from "../stores/useGameStore";

export function VerifyPage() {
  const initialFlightId = useGameStore((s) => s.verifyFlightId);
  const [flightIdInput, setFlightIdInput] = useState(initialFlightId ?? "");
  const [bundle, setBundle] = useState<VerificationBundle | null>(null);
  const [report, setReport] = useState<IndependentVerificationReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadBundle = async (id: string) => {
    if (!id.trim()) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const res = await fetch(`${API_URL}/api/flights/${encodeURIComponent(id.trim())}/verify`);
      if (!res.ok) throw new Error("Flight verification record not found.");
      const data = (await res.json()) as VerificationBundle;
      setBundle(data);
    } catch (err) {
      setBundle(null);
      setError(err instanceof Error ? err.message : "Failed to load verification data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialFlightId) {
      setFlightIdInput(initialFlightId);
      void loadBundle(initialFlightId);
    }
  }, [initialFlightId]);

  const runVerification = () => {
    if (!bundle) return;
    const result = verifyFlightOutcome({
      flightId: bundle.flightId,
      algorithmVersion: bundle.algorithmVersion,
      capacity: normalizeCapacityForRandomness(bundle.capacity),
      survivorCount: bundle.survivorCount,
      canonicalRoster: bundle.canonicalRoster as Hex[],
      rosterCommitment: bundle.rosterCommitment as Hex | null,
      seatSeed: bundle.entropyRequests.SEAT_ASSIGNMENT.seed as Hex | null,
      initialSeatAssignments: bundle.initialSeatAssignments.map((x) => ({
        pseudonymHash: x.pseudonymHash as Hex,
        seat: x.seat,
      })),
      initialSeatCommitment: bundle.initialSeatCommitment as Hex | null,
      finalSeatMapping: bundle.finalSeatMapping.map((x) => ({
        pseudonymHash: x.pseudonymHash as Hex,
        seat: x.seat,
      })),
      finalSeatCommitment: bundle.finalSeatCommitment as Hex | null,
      flightSeed: bundle.entropyRequests.FLIGHT_CONFIG.seed as Hex | null,
      recordedFlightDurationSec: bundle.flightDurationSec,
      recordedCrashEnvironment: bundle.crashEnvironment,
      winnerSeed: bundle.entropyRequests.WINNERS.seed as Hex | null,
      recordedWinningSeats: bundle.winningSeats,
    });
    setReport(result);
  };

  const downloadJson = () => {
    if (!bundle) return;
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flight404-verify-${bundle.flightNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-wider text-white">
          VERIFY <span className="text-lavender">FLIGHT</span>
        </h1>
        <p className="text-sm text-slate-300 mt-1 max-w-2xl">
          Flight outcomes are generated using Pyth Entropy. Anyone can independently reproduce the seat assignments and winning seats.
        </p>
      </div>

      {/* Lookup Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadBundle(flightIdInput);
        }}
        className="hud-panel rounded-2xl p-4 flex flex-col sm:flex-row gap-3"
      >
        <input
          value={flightIdInput}
          onChange={(e) => setFlightIdInput(e.target.value)}
          placeholder="Enter Flight ID (e.g. flt_...)"
          className="flex-1 px-4 py-2.5 rounded-xl bg-midnight border border-white/15 font-mono text-sm text-white focus:outline-none focus:border-lavender"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 rounded-xl hud-btn-primary text-xs font-display uppercase tracking-wider flex items-center justify-center gap-2"
        >
          <Search className="w-4 h-4" /> Load Data
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-crimson/15 border border-crimson/40 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {bundle && (
        <div className="space-y-5">
          {/* Status Banner */}
          <div className="hud-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <span className="font-display font-bold text-2xl text-white">{bundle.flightNumber}</span>
                {bundle.isBlockchainVerified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] text-xs font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" /> On-Chain Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] text-xs font-bold">
                    <AlertTriangle className="w-3.5 h-3.5" /> MOCK RANDOMNESS (NOT ON-CHAIN)
                  </span>
                )}
              </div>
              <div className="text-xs font-mono text-slate-400">
                Network: {bundle.blockchainNetwork} · Algorithm: {bundle.algorithmVersion}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={runVerification}
                className="px-5 py-2.5 rounded-xl hud-btn-primary text-xs font-display uppercase tracking-wider"
              >
                Verify Results
              </button>
              <button
                type="button"
                onClick={downloadJson}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> JSON
              </button>
            </div>
          </div>

          {/* Live Verification Output */}
          {report && (
            <div
              className={`rounded-2xl p-5 border ${
                report.verified
                  ? "bg-[#22C55E]/10 border-[#22C55E]/45"
                  : "bg-crimson/10 border-crimson/45"
              }`}
            >
              <div className="flex items-center gap-2 mb-3">
                {report.verified ? (
                  <CheckCircle2 className="w-5 h-5 text-[#22C55E]" />
                ) : (
                  <XCircle className="w-5 h-5 text-crimson" />
                )}
                <h2 className="font-display font-bold text-lg text-white">
                  {report.verified
                    ? "DETERMINISTIC RECOMPUTATION PASSED"
                    : "VERIFICATION FAILED"}
                </h2>
              </div>
              <div className="space-y-2 text-xs font-mono">
                {report.checks.map((c) => (
                  <div key={c.name} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-midnight/70">
                    <span className={c.passed ? "text-[#22C55E]" : "text-crimson"}>
                      {c.passed ? "✓" : "✗"} {c.name}
                    </span>
                    <span className="text-slate-400">
                      computed: {shortenHash(c.computed, 10, 6)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Entropy Requests */}
          <div className="grid md:grid-cols-3 gap-4">
            {(["SEAT_ASSIGNMENT", "FLIGHT_CONFIG", "WINNERS"] as const).map((purpose) => {
              const req = bundle.entropyRequests[purpose];
              return (
                <div key={purpose} className="hud-panel rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-display font-bold text-lavender tracking-wider">{purpose}</div>
                  <div className="font-mono text-slate-300">
                    Status: <strong className="text-white">{req.status}</strong>
                  </div>
                  <div className="font-mono text-slate-400">Seq: #{req.sequenceNumber}</div>
                  <div className="font-mono text-slate-400 break-all">
                    Seed: <span className="text-slate-200">{shortenHash(req.seed, 10, 8)}</span>
                  </div>
                  {req.requestTxHash && bundle.explorerUrl && (
                    <a
                      href={`${bundle.explorerUrl}/tx/${req.requestTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-lavender hover:underline"
                    >
                      Explorer Tx <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>

          {/* Commitments & Metadata */}
          <div className="hud-panel rounded-2xl p-5 grid sm:grid-cols-2 gap-4 text-xs font-mono">
            <div>
              <div className="text-slate-400 mb-1">Roster Commitment</div>
              <div className="break-all text-slate-200">{bundle.rosterCommitment ?? "—"}</div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">Initial Seat Commitment</div>
              <div className="break-all text-slate-200">{bundle.initialSeatCommitment ?? "—"}</div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">Final Seat Mapping Commitment</div>
              <div className="break-all text-slate-200">{bundle.finalSeatCommitment ?? "—"}</div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">Winning Seats</div>
              <div className="text-[#22C55E] font-bold text-sm">{bundle.winningSeats.join(", ") || "—"}</div>
            </div>
          </div>

          {/* Notes */}
          <div className="hud-panel rounded-2xl p-4 space-y-1.5 text-xs text-slate-300">
            {bundle.notes.map((n, i) => (
              <p key={i}>• {n}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
