import ContentWorkspace from "./ContentWorkspace";
export default function ContentPage({searchParams}:{searchParams:Promise<{mediaPage?:string;sermonPage?:string;upcomingPage?:string;pastPage?:string}>}){return <ContentWorkspace section="overview" searchParams={searchParams}/>}
