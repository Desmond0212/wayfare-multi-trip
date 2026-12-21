import { useState } from "react";
import { photoUrl } from "@/lib/api-client";
import type { Photo, Place } from "@/lib/model";
import { CATEGORY_META } from "@/lib/places";
import { cn } from "@/lib/utils";
import { CATEGORY_STYLE } from "@/components/places/category-style";

/** The place's own photo, else its Wikimedia picture, else a category-coloured tile. */
export function coverSource(place: Place, photos: Photo[]): string | null {
  const own = photos.find((p) => p.placeId === place.id);
  if (own) return photoUrl(own.id);
  return place.imageUrl;
}

export function PlaceCover({
  place,
  photos,
  className,
  iconClassName,
}: {
  place: Place;
  photos: Photo[];
  className?: string;
  iconClassName?: string;
}) {
  const src = coverSource(place, photos);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const Icon = CATEGORY_META[place.category].icon;
  const showImage = src && failedSrc !== src;
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-gradient-to-br",
        CATEGORY_STYLE[place.category].cover,
        className,
      )}
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <Icon
          className={cn("absolute inset-0 m-auto size-8 text-white/85", iconClassName)}
          aria-hidden
        />
      )}
    </div>
  );
}
