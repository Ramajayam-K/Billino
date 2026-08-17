"use client";
import { useEffect } from "react";

export function PrintTrigger({ autoPrint }: { autoPrint: boolean }) {
  useEffect(()=>{if(autoPrint){const timer=window.setTimeout(()=>window.print(),250);return()=>window.clearTimeout(timer)}},[autoPrint]);
  return null;
}
