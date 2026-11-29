// 启动 Chromium，并把「环境起不来」与「断言失败」分开。
//
// 为什么需要这个文件：这台开发机同时跑着好几个会话的浏览器，swap 打满时
// Chromium 会在启动阶段就被 SIGABRT/SIGKILL 掉。那种情况下 node 抛的是
// browserType.launch，退出码同样是 1 —— 和「判据真的报红」无法区分。
// 一份把环境抖动记成模型失败的证据，比没有证据更坏，所以这里：
//   1) 启动失败先重试；
//   2) 重试仍失败就抛 ENV_UNAVAILABLE，由调用方以退出码 2 收尾（不是 1）。
//
// 依赖位置不写死：见 ./playwright.mjs（PLAYWRIGHT_MODULE / CHROME 覆盖，否则自动发现）。
import { loadPlaywright, resolveChrome, resolvePlaywrightModule } from './playwright.mjs';

export class EnvUnavailable extends Error {
  constructor(msg, cause) { super(msg); this.name = 'EnvUnavailable'; this.cause = cause; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 兼容旧调用点；真正的发现逻辑在 ./playwright.mjs。 */
export function defaults() {
  return { PW: resolvePlaywrightModule(), CHROME: resolveChrome() };
}

/**
 * @param {{retries?:number, minWaitMs?:number, args?:string[]}} opts
 * @returns {Promise<{browser:any, chromium:any, chrome:string|null}>}
 */
export async function launchChromium(opts = {}) {
  const retries = opts.retries ?? 4;
  const minWait = opts.minWaitMs ?? 1200;

  let chromium, chrome;
  try { ({ chromium, chrome } = await loadPlaywright()); }
  catch (e) {
    if (e.name === 'PlaywrightUnavailable' || e.message.startsWith('CHROME 指向')) {
      throw new EnvUnavailable(e.message, e);
    }
    throw e;
  }

  const launchOpts = {
    ...(chrome ? { executablePath: chrome } : {}),
    args: ['--disable-background-networking', '--disable-crash-reporter', '--disable-breakpad', ...(opts.args || [])],
  };

  let last;
  for (let i = 0; i <= retries; i++) {
    try {
      const browser = await chromium.launch(launchOpts);
      return { browser, chromium, chrome };
    } catch (e) {
      last = e;
      if (i < retries) await sleep(minWait * (i + 1));
    }
  }
  throw new EnvUnavailable(
    `Chromium 起不来（已重试 ${retries} 次）。这通常是宿主资源紧张，不是页面判据失败。\n` +
    `  浏览器：${chrome || '(Playwright 默认)'}\n` +
    `  最后一次错误：${last && last.message ? last.message.split('\n')[0] : last}\n` +
    `可稍后重跑；或用 PLAYWRIGHT_MODULE / CHROME 指定另一份浏览器。`,
    last);
}

/** 退出码约定：0 = PASS，1 = 判据失败，2 = 环境不可用（两者不能混为一谈）。 */
export const EXIT = { pass: 0, fail: 1, env: 2 };

/* 浏览器「起来了又死」也算环境：宿主 swap 打满时 Chromium 会在 newPage/goto 阶段被内核杀掉，
   抛的是 Target closed / crashed / SIGABRT。这类错误若按普通异常冒出去就是退出码 1，
   读者会当成「判据没通过」—— 正是这一轮要消灭的假信号。 */
const FATAL = [/has been closed/i, /Target (page, context or browser )?closed/i, /browser has crashed/i,
  /Browser closed/i, /SIGABRT/i, /SIGKILL/i, /Protocol error .*Target closed/i];
export const isBrowserFatal = e => {
  const msg = String(e && (e.message || e));
  return FATAL.some(re => re.test(msg));
};

/* 只有**导航**超时算环境。复验者在资源紧的机器上一轮撞到 5 次 page.goto 超时，
   全都伪装成了「判据失败」。但另外两类必须留在判据侧，否则会把产品缺陷说成环境：
     · `ERR_FILE_NOT_FOUND`：本仓库少一个 HTML，是打包故障；
     · `locator.click/waitFor` 超时：设备好好的，只是新版把原来的入口弄没了。
     主管实测：只改掉「紧凑 4460」按钮的名字，旧正则会把它归成退出码 2。
   所以正则绑定在导航 API 上，不匹配一切含 Timeout 的消息。 */
const NAV_TIMEOUT = [/page\.goto:.*[Tt]imeout/i, /Navigation timeout/i, /net::ERR_(CONNECTION|TIMED_OUT|NAME_NOT_RESOLVED)/i];
export const isNavTimeout = e => NAV_TIMEOUT.some(re => re.test(String(e && e.message)));
export const isMissingLocalFile = e => /ERR_FILE_NOT_FOUND/i.test(String(e && e.message));

/* 产品入口失效：页面起得来、设备正常，但按钮/读数不在了。这是**产品**结论，退出码 1。
   单独分类只为了让输出能说人话：「入口找不到」而不是「判据没通过」。 */
export const isProductEntryLost = e => {
  const msg = String(e && e.message);
  return isMissingLocalFile(e) || /locator\.(click|fill|press|waitFor|textContent|isVisible):.*[Tt]imeout/i.test(msg)
    || /waitForFunction:.*[Tt]imeout/i.test(msg);
};

/**
 * 包住 main()，把环境错误映射成退出码 2。
 * @param {() => Promise<void>} main
 */
export async function runGuarded(main) {
  try {
    await main();
  } catch (e) {
    if (e instanceof EnvUnavailable) {
      console.error(`\nENV_UNAVAILABLE：${e.message}`);
      process.exit(EXIT.env);
    }
    // 断言失败（assert）与页面报错保持退出码 1；只有「浏览器自己没了」才算环境。
    if (isBrowserFatal(e) || isNavTimeout(e)) {
      console.error(`\nENV_UNAVAILABLE：浏览器在运行中退出，不是判据结论。\n` +
        `  ${String(e.message).split('\n')[0]}\n` +
        `  这一轮没有完成测量；宿主资源紧张时重跑即可。`);
      process.exit(EXIT.env);
    }
    // 产品入口不见了（按钮/读数找不到）：退出码 1，但说清楚不是宿主慢。
    if (isProductEntryLost(e)) {
      console.error(`\n判定：FAIL —— 产品入口失效（设备与环境正常，页面里找不到预期控件）。\n` +
        `  ${String(e.message).split('\n')[0]}\n` +
        `  这通常意味着新版改了按钮文字/结构，旧路径已走不通；不是浏览器或资源问题。`);
      process.exit(EXIT.fail);
    }
    // 真实判据失败：给一行人话 + 退出码 1，而不是让堆栈自生自灭。
    if (e && (e.name === 'AssertionError' || e.code === 'ERR_ASSERTION')) {
      console.error(`\n判定：FAIL —— ${String(e.message).split('\n')[0]}`);
      process.exit(EXIT.fail);
    }
    console.error(`\n判定：FAIL（页面或脚本错误）—— ${String(e && e.message).split('\n')[0]}`);
    console.error(String(e && e.stack || '').split('\n').slice(0, 6).join('\n'));
    process.exit(EXIT.fail);
  }
}
