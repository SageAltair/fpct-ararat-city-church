import ContentWorkspace from "../ContentWorkspace";
export default function SectionPage({searchParams}:{searchParams:Promise<{mediaPage?:string;sermonPage?:string;upcomingPage?:string;pastPage?:string}>}){return <ContentWorkspace section="events" searchParams={searchParams}/>}
