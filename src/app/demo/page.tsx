import {PlatformPreview} from "@/components/marketing/PlatformPreview";
import {Overview} from "@/features/workspace/Overview";
import {DemoFollowUps} from "@/features/workspace/DemoFollowUps";
import "@/styles/landing.css";

export default function Page(){
  return <Overview base="/demo"><DemoFollowUps/><PlatformPreview/></Overview>;
}
