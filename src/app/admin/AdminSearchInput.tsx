"use client";
import {useAdminLanguage} from "./AdminLanguage";
export default function AdminSearchInput({name,defaultValue,sw,en,className}:{name:string;defaultValue?:string;sw:string;en:string;className:string}){const {t}=useAdminLanguage();return <input name={name} defaultValue={defaultValue??""} placeholder={t(sw,en)} className={className}/>;}
