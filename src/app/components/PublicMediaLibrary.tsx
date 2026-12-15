"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type Language = "sw" | "en";
type PublicMedia = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  media_type: "image" | "audio" | "video" | "document";
  file_url: string;
  mime_type: string | null;
  alt_text: string | null;
};

export default function PublicMediaLibrary({ language }: { language: Language }) {
  const [items, setItems] = useState<PublicMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/public/media", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Media library unavailable");
        return response.json();
      })
      .then((data) => {
        if (active) setItems(Array.isArray(data.media) ? data.media : []);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sw = language === "sw";

  return (
    <section className="section-wrap mt-16 border-t border-[#dedfd8] pt-12">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#a18450]">
            {sw ? "NYENZO ZILIZOONGEZWA" : "ADDED TO THE LIBRARY"}
          </p>
          <h2 className="mt-2 font-serif text-3xl text-[#263b30]">
            {sw ? "Rasilimali za kanisa" : "Church resources"}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#6c766e]">
            {sw
              ? "Sikiliza, tazama na fungua nyenzo zilizochapishwa na kanisa."
              : "Listen to, watch and open resources published by the church."}
          </p>
        </div>
        <span className="text-xs text-[#899188]">
          {items.length} {sw ? "rasilimali" : "resources"}
        </span>
      </div>

      {loading && (
        <p className="border-y border-[#e1e3dc] py-6 text-sm text-[#6c766e]">
          {sw ? "Inapakia rasilimali..." : "Loading resources..."}
        </p>
      )}
      {failed && (
        <p role="status" className="border-y border-[#e1e3dc] py-6 text-sm text-[#805c2d]">
          {sw ? "Rasilimali mpya hazikuweza kupakiwa kwa sasa." : "New resources could not be loaded right now."}
        </p>
      )}
      {!loading && !failed && items.length === 0 && (
        <p className="border-y border-[#e1e3dc] py-6 text-sm text-[#6c766e]">
          {sw ? "Hakuna rasilimali mpya zilizochapishwa bado." : "No additional resources have been published yet."}
        </p>
      )}

      {items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => (
            <article key={item.id} className="overflow-hidden border border-[#e1e3dc] bg-white">
              {item.media_type === "image" && (
                <a href={item.file_url} target="_blank" rel="noreferrer" className="block bg-[#f1f1eb]">
                  <Image
                    src={item.file_url}
                    alt={item.alt_text || item.title}
                    width={900}
                    height={620}
                    unoptimized
                    className="h-52 w-full object-cover"
                  />
                </a>
              )}
              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#a18450]">
                    {String(index + 1).padStart(2, "0")} / {item.category}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-[#899188]">{item.media_type}</span>
                </div>
                <h3 className="mt-3 font-serif text-xl text-[#263b30]">{item.title}</h3>
                {item.description && <p className="mt-2 text-sm leading-6 text-[#6c766e]">{item.description}</p>}

                {item.media_type === "audio" && (
                  <audio className="mt-4 w-full" controls preload="none" src={item.file_url}>
                    {sw ? "Kivinjari hiki hakiwezi kucheza sauti." : "Your browser cannot play this audio."}
                  </audio>
                )}
                {item.media_type === "video" && (
                  <video className="mt-4 aspect-video w-full bg-black" controls preload="none" src={item.file_url}>
                    {sw ? "Kivinjari hiki hakiwezi kucheza video." : "Your browser cannot play this video."}
                  </video>
                )}
                {item.media_type === "document" && (
                  <a href={item.file_url} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs font-semibold text-[#526b58] underline underline-offset-4">
                    {sw ? "Fungua nyaraka" : "Open document"} ↗
                  </a>
                )}
                {item.media_type === "image" && (
                  <a href={item.file_url} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs font-semibold text-[#526b58] underline underline-offset-4">
                    {sw ? "Tazama picha" : "View image"} ↗
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
