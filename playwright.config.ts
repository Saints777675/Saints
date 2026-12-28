import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir:"./tests",testMatch:"**/*.spec.ts",testIgnore:"**/auth/**",outputDir:"test-results/public",workers:2,use:{baseURL:"http://127.0.0.1:3173"},
  webServer:{command:"pnpm preview:local 3173",url:"http://127.0.0.1:3173",env:{
    SAINTS_DEMO_MODE:process.env.SAINTS_DEMO_MODE ?? "1",
    SAINTS_INTERNAL_DEMO:"1",
    NEXT_PUBLIC_SUPABASE_URL:"",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"",SAINTS_AI_BACKEND_URL:"",SAINTS_AI_GATEWAY_SECRET:"",
  }},
  projects:[{name:"Chrome",use:{browserName:"chromium",channel:"chromium"}},{name:"Edge",use:{channel:"msedge"}},{name:"Firefox",use:{browserName:"firefox"}},{name:"WebKit",use:{browserName:"webkit"}}]
});
