"use client";

import { useState } from "react";
import { MapPin, Minus, Navigation, Plus } from "lucide-react";

export interface CenterLocationMapProps {
  centerName: string;
  address: string;
  pinCode: string;
  latitude: number | null;
  longitude: number | null;
}

const MAP_CONFIG = {
  provider: process.env.NEXT_PUBLIC_MAP_PROVIDER ?? "preview",
  googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
};

export function CenterLocationMap({
  centerName,
  address,
  pinCode,
  latitude,
  longitude,
}: CenterLocationMapProps) {
  const [zoom, setZoom] = useState(15);

  const hasCoords =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    typeof longitude === "number" &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180;

  const queryTarget = hasCoords
    ? `${latitude},${longitude}`
    : `${centerName}, ${address}, ${pinCode}`;

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    queryTarget
  )}`;
  const viewMapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    queryTarget
  )}`;

  const useGoogleEmbed =
    MAP_CONFIG.provider === "google" &&
    Boolean(MAP_CONFIG.googleMapsApiKey.trim());

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div
        style={{
          position: "relative",
          height: 168,
          borderRadius: 12,
          overflow: "hidden",
          border: "1px solid #cbd5e1",
          background:
            "linear-gradient(135deg, #ecfdf5 0%, #e0f2fe 55%, #fef9c3 100%)",
        }}
      >
        {useGoogleEmbed ? (
          <iframe
            title={`Map of ${centerName}`}
            width="100%"
            height="100%"
            style={{ border: 0 }}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(
              MAP_CONFIG.googleMapsApiKey
            )}&q=${encodeURIComponent(queryTarget)}&zoom=${zoom}`}
          />
        ) : (
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: 12,
              backgroundImage:
                "radial-gradient(circle at 30% 35%, rgba(16,185,129,0.16) 0, transparent 45%), linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)",
              backgroundSize: "100% 100%, 26px 26px, 26px 26px",
              transform: `scale(${1 + (zoom - 15) * 0.06})`,
              transition: "transform 0.18s ease",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: "6px 10px",
                boxShadow: "0 4px 12px rgba(15,23,42,0.1)",
                textAlign: "center",
                maxWidth: "88%",
                marginBottom: 6,
              }}
            >
              <strong
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  color: "#0f172a",
                  lineHeight: 1.25,
                }}
              >
                {centerName}
              </strong>
              <span
                style={{
                  display: "block",
                  fontSize: "0.66rem",
                  color: "#475569",
                  lineHeight: 1.25,
                }}
              >
                {address}, {pinCode}
              </span>
            </div>
            <MapPin size={26} color="#dc2626" fill="#fecaca" aria-hidden="true" />
          </div>
        )}

        <div
          style={{
            position: "absolute",
            right: 8,
            bottom: 8,
            display: "grid",
            gap: 4,
            zIndex: 5,
          }}
        >
          <button
            type="button"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
            style={{
              width: 26,
              height: 26,
              minHeight: 26,
              padding: 0,
              borderRadius: 6,
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              color: "#0f172a",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(12, z - 1))}
            style={{
              width: 26,
              height: 26,
              minHeight: 26,
              padding: 0,
              borderRadius: 6,
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              color: "#0f172a",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <Minus size={13} />
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            height: 32,
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: "#ffffff",
            color: "#0f172a",
            fontSize: "0.72rem",
            fontWeight: 700,
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          <Navigation size={13} color="#0b6e31" aria-hidden="true" />
          <span>Get Directions</span>
        </a>
        <a
          href={viewMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            height: 32,
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: "#ffffff",
            color: "#0f172a",
            fontSize: "0.72rem",
            fontWeight: 700,
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          <MapPin size={13} color="#0b6e31" aria-hidden="true" />
          <span>View on Google Maps</span>
        </a>
      </div>
    </div>
  );
}
