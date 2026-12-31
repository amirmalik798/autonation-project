"use client";

import Image from "next/image";
import { useMemo, useState, type KeyboardEvent } from "react";
import type { VehicleImage } from "../../lib/data";
import { shouldUnoptimizeVehicleImage, vehicleMediaUrl } from "../../lib/media";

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
  const activeImageSrc = vehicleMediaUrl(activeImage?.image_url || "");
  const showPrevious = () => setActiveIndex((index) => (index - 1 + gallery.length) % gallery.length);
  const showNext = () => setActiveIndex((index) => (index + 1) % gallery.length);

  function handleGalleryKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (gallery.length < 2) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showPrevious();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showNext();
    }
  }

  return (
    <>
      <div className="vehicle-detail-image-stage" role="group" aria-label={vehicleName + " photo gallery"} tabIndex={0} onKeyDown={handleGalleryKeyDown}>
        <Image
          src={activeImageSrc}
          alt={activeImage?.alt_text || vehicleName}
          fill
          unoptimized={shouldUnoptimizeVehicleImage(activeImageSrc)}
          priority
          sizes="(max-width: 980px) 100vw, 62vw"
        />
        <div className="vehicle-detail-image-shade" />
        {gallery.length > 1 && (
          <div className="vehicle-detail-gallery-controls">
            <button type="button" onClick={showPrevious} aria-label="Show previous vehicle photo">‹</button>
            <button type="button" onClick={showNext} aria-label="Show next vehicle photo">›</button>
          </div>
        )}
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
        <div className="vehicle-detail-gallery-thumbnails" role="group" aria-label="Choose a vehicle photo">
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
                src={vehicleMediaUrl(image.image_url)}
                alt={image.alt_text || vehicleName + " photo " + (index + 1)}
                fill
                unoptimized={shouldUnoptimizeVehicleImage(vehicleMediaUrl(image.image_url))}
                sizes="120px"
              />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
