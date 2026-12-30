"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import type { VehicleImage } from "../../lib/data";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

function mediaUrl(path: string) {
  return path.startsWith("http://") || path.startsWith("https://") ? path : API_BASE + path;
}

export function VehicleGallery({
  vehicleName,
  bodyType,
  modelYear,
  images,
  coverImageUrl,
}: {
  vehicleName: string;
  bodyType?: string | null;
  modelYear: number;
  images?: VehicleImage[];
  coverImageUrl: string;
}) {
  const gallery = useMemo(
    () => images?.length
      ? [...images].sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)) || (a.sort_order || 0) - (b.sort_order || 0))
      : [{ id: "cover", image_url: coverImageUrl, alt_text: vehicleName, is_primary: true }],
    [images, coverImageUrl, vehicleName],
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const activeImage = gallery[activeIndex];

  return (
    <>
      <div className="vehicle-detail-image-stage">
        <Image
          src={mediaUrl(activeImage?.image_url || "")}
          alt={activeImage?.alt_text || vehicleName}
          fill
          unoptimized
          priority
          sizes="(max-width: 980px) 100vw, 62vw"
        />
        <div className="vehicle-detail-image-shade" />
        <div className="vehicle-detail-image-topline">
          <span className="vehicle-detail-gallery-counter"><i /> PHOTO {String(activeIndex + 1).padStart(2, "0")} <b>/</b> {String(Math.max(gallery.length, 1)).padStart(2, "0")}</span>
          <span className="vehicle-detail-image-index">AUTONATION <b>·</b> RWANDA</span>
        </div>
        <div className="vehicle-detail-image-bottom">
          <span>VEHICLE PRESENTATION</span>
          <span>{bodyType || "VEHICLE"} <b>·</b> {modelYear}</span>
        </div>
      </div>
      {gallery.length > 1 && (
        <div className="vehicle-detail-gallery-thumbnails" aria-label="Vehicle photo gallery">
          {gallery.map((image, index) => (
            <button
              type="button"
              key={image.id}
              className={index === activeIndex ? "active" : ""}
              onClick={() => setActiveIndex(index)}
              aria-label={"Show vehicle photo " + (index + 1)}
              aria-pressed={index === activeIndex}
            >
              <Image
                src={mediaUrl(image.image_url)}
                alt={image.alt_text || vehicleName + " photo " + (index + 1)}
                fill
                unoptimized
                sizes="120px"
              />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
