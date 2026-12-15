"use client";
import { useAdminLanguage } from "./AdminLanguage";
export default function AdminText({sw,en}:{sw:string;en:string}){const {language}=useAdminLanguage();return <>{language==="sw"?sw:en}</>;}
