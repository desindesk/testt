import config from '../../playwright.config';
export default {...config,webServer:{...config.webServer,cwd:process.cwd()},testDir:__dirname,testMatch:'coverage.spec.ts',timeout:240000};

