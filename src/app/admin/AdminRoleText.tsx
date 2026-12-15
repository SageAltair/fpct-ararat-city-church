"use client";
import {useAdminLanguage} from "./AdminLanguage";
const labels:Record<string,[string,string]>={super_admin:["Msimamizi mkuu","Super administrator"],church_admin:["Msimamizi wa kanisa","Church administrator"],pastor:["Mchungaji","Pastor"],ministry_leader:["Kiongozi wa huduma","Ministry leader"],finance_officer:["Afisa fedha","Finance officer"],media_editor:["Mhariri wa maudhui","Media editor"],member:["Mshirika","Member"],secretary:["Katibu wa kanisa","Church secretary"],ordinary_member:["Mshirika wa kawaida","Ordinary member"]};
export default function AdminRoleText({role}:{role:string}){const {t}=useAdminLanguage();const key=role.toLowerCase().trim().replace(/[ -]+/g,"_");const pair=labels[key];return <>{pair?t(...pair):role.replaceAll("_"," ")}</>;}
