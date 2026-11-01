"use client"

import Image from "next/image"

export function PhoneMockup() {
  return (
    <div className="relative mx-auto w-[280px] sm:w-[320px] rounded-[2.6rem] border border-line-strong bg-gradient-to-b from-surface-2 to-base p-2.5 shadow-[0_40px_120px_-30px_rgba(184,255,46,0.35)]">
      <div className="absolute left-1/2 top-3.5 z-20 h-1.5 w-16 -translate-x-1/2 rounded-full bg-line-strong" />
      <div className="relative overflow-hidden rounded-[2.1rem] border border-line bg-base">
        <Image
          src="/Edit_image_removing_phone_8a471e64.jpg"
          alt="AI video recreating a scene with user assets"
          width={320}
          height={568}
          className="aspect-[9/16] h-auto w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-base/80 to-transparent" />
      </div>
      <div
        className="pointer-events-none absolute -bottom-6 -right-6 h-28 w-28 rounded-full bg-[radial-gradient(closest-side,rgba(184,255,46,0.25),transparent)]"
        aria-hidden="true"
      />
    </div>
  )
}
