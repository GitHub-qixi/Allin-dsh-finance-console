/**
 * dsh-finance-console — Client half.
 *
 * A left-column entry (`sidebar.panellist`) selects a global page (`main`) that
 * renders the Finance console as a dense back-office screen: a top bar, a
 * secondary navigation column, a KPI strip, a filter bar, and a data table for
 * site accounts and for apps.
 *
 * A global page owns no Session binding, so work that needs the Conversation —
 * sending an instruction, opening a site in the Sidebar browser — is queued in
 * `outbox` and carried out by the relay mounted under the composer.
 *
 * Records live in this browser's `localStorage` (`dsh-finance-console.v1`).
 * Passwords are local plain text, a deliberate prototype trade-off documented
 * in README; the instruction sent to the Agent never carries the password.
 */
window.__ModuleLoader__.load({
  id: 'dsh-finance-console',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useState } = React

    const PACKAGE_ID = 'dsh-finance-console'
    /** Panel id: the sidebar entry and the `main` cell share it. */
    const PANEL_ID = 'finance-console'
    const NAMESPACE = 'financeConsole'
    const STORE_KEY = 'dsh-finance-console.v1'
    const STORE_VERSION = 1
    const EXPORT_NAME = 'finance-console.json'

    /** Category order used by the filter chips and the grouped list. */
    const CATEGORIES = ['代账软件', '电子税务', '银行网银', '社保公积金', '发票与签章']

    /** Mainstream finance entry points offered by the “add” dialog. */
    const PRESETS = [
      { id: 'kdzwy', name: '金蝶账无忧', url: 'https://vip3.kdzwy.com/guanjia', category: '代账软件', brand: '#2f6fd0' },
      { id: 'jdy', name: '金蝶精斗云', url: 'https://www.jdy.com', category: '代账软件', brand: '#2f6fd0' },
      { id: 'hkj', name: '畅捷通好会计', url: 'https://hkj.chanjet.com', category: '代账软件', brand: '#b4452c' },
      { id: 'ydz', name: '用友易代账', url: 'https://ydz.yonyou.com', category: '代账软件', brand: '#b4452c' },
      { id: 'etax', name: '电子税务局', url: 'https://etax.chinatax.gov.cn', category: '电子税务', brand: '#1f6f8b' },
      { id: 'inv-veri', name: '发票查验平台', url: 'https://inv-veri.chinatax.gov.cn', category: '电子税务', brand: '#1f6f8b' },
      { id: 'icbc', name: '工商银行企业网银', url: 'https://corporbank.icbc.com.cn', category: '银行网银', brand: '#a8322f' },
      { id: 'ccb', name: '建设银行企业网银', url: 'https://ebank.ccb.com', category: '银行网银', brand: '#1f4f8f' },
      { id: 'cmb', name: '招商银行企业网银', url: 'https://ebank.cmbchina.com', category: '银行网银', brand: '#a8322f' },
      { id: 'boc', name: '中国银行企业网银', url: 'https://ebsnew.boc.cn', category: '银行网银', brand: '#a8322f' },
      { id: 'abc', name: '农业银行企业网银', url: 'https://ebank.abchina.com', category: '银行网银', brand: '#2f7d5f' },
      { id: 'si', name: '社保公共服务平台', url: 'https://si.12333.gov.cn', category: '社保公积金', brand: '#2f7d5f' },
      { id: 'chinaport', name: '中国电子口岸', url: 'https://www.chinaport.gov.cn', category: '发票与签章', brand: '#3d6bb3' },
      { id: 'bestsign', name: '上上签电子签章', url: 'https://www.bestsign.cn', category: '发票与签章', brand: '#5a54c9' },
    ]

    /** Avatar colours for custom sites, picked by name. */
    const PALETTE = ['#2f6fd0', '#1c7f5c', '#a8322f', '#5a54c9', '#8a6a1f', '#1f6f8b', '#7a4b8a']

    /** Guard key: the bundled skill apps are imported once per browser. */
    const SKILL_IMPORT_KEY = 'dsh-finance-console.v1.skill.zhangwuyou'

    /** Guard key: app ids this browser already took from the Host queue. */
    const HOST_IMPORT_KEY = 'dsh-finance-console.v1.hostimports'

    /** Where the Host half serves the queue of apps the Agent created in chat. */
    const HOST_QUEUE_ROUTE = '/finance-console/apps'

    /** Diagnostic key: the last relay mount, shown in the help panel. */
    const RELAY_PROBE_KEY = 'dsh-finance-console.v1.relayprobe'

    /**
     * The apps distilled from the `zhangwuyou` skill (金蝶账无忧代账系统).
     * Every step is a verified fact from that skill: the login page, the
     * mousedown-only submit, the 1366px list clipped by the sidebar, the
     * about:blank popup the Sidebar drops, and the routes that change hash.
     * The skill file itself stays where it is; this is a copy of its procedure.
     */
    const SKILL_APP_TEMPLATE = {
      site: {
        siteId: 'kdzwy',
        name: '金蝶账无忧',
        url: 'https://gj.kdzwy.com/index_new.html',
        category: '代账软件',
        note: '技能模板：登录页 gj.kdzwy.com/index_new.html；V6.0 后台域名随账号不同（vipN-gj.kdzwy.com/acct-web/guanjia/#/home）',
      },
      apps: [
        {
          name: '登录账无忧（V6.0 密码登录）',
          note: '密码由本人输入；提交只认 mousedown',
          steps: [
            '打开 https://gj.kdzwy.com/index_new.html，等到标题含「账无忧登录」且出现「立即登录」',
            '版本 Tab 默认 V6.0，用户没明说就不要切；切换判据是 .tabs-item.active-tab 的文案等于目标',
            '手机号与密码由本人在页面输入，不代填、不索取、不写入任何地方',
            '提交只认 mousedown：对 #sub-btn 派发 mousedown + mouseup 合成事件；不要用 click、不要按 Enter（会把表单真提交成 405 白页）',
            '登录成功判据：URL 变为 vipN-gj.kdzwy.com/acct-web/guanjia/?…#/home，标题变「账无忧」且左侧出现竖向主菜单',
            '登录后先关掉「公告发布」弹窗，再继续下一步',
          ],
        },
        {
          name: '快捷记账：未记账 → 新增凭证',
          note: '技能里最常用的固定四步',
          steps: [
            '首页先 window.scrollTo(0,0) 且 document.documentElement.scrollLeft=0，再点面包屑的「首页」标签',
            '点看板「代账服务」里的「未记账」整张卡片（div.con_l_c_conItem_new），不要只点文字',
            '列表出现后把 document.documentElement.scrollLeft 设为 470，让「操作」列进入可视区',
            '注入 window.open 垫片后点目标行的「进账簿」；仍没开标签就取 customer/accounturl 返回的地址新开标签',
            '账簿跳到 vip3-kj.kdzwy.com/accounting/index.html?dbId=… 后，把账套名与「2026年第X期」回报给我核对',
            '点首页「新增凭证」卡片进入 #/voucher/voucher-add，按我交代的摘要、科目、借贷金额录入',
            '保存或暂存前，一句话复述凭证日期、摘要与借贷合计',
          ],
        },
        {
          name: '服务管理：查客户并进账簿',
          note: '操作列在屏外，先横向滚动',
          steps: [
            '左侧 记账报税 → 记账 → 记账服务 进入服务管理列表（或首页点「未记账」卡片）',
            '到达判据：面包屑「首页 / 工商年报总览 / 代账服务」，二级标签出现「服务管理 / 收票 / 记账 / 报税」',
            '用列表顶部搜索按客户名称、编号、联系人、联系电话或业务员定位目标客户',
            '先 document.documentElement.scrollLeft=470，否则「操作」列（x≈1211）在屏外，点了也打空',
            '点「进账簿」前先注入 window.open 垫片；仍失败就取 customer/accounturl 的地址再新开标签',
            '回首页看板前把 scrollLeft 归零，否则卡片落在负坐标点不到',
          ],
        },
        {
          name: '录凭证（记账系统）',
          note: '写入动作：只按交代录入，不自己编分录',
          steps: [
            '在记账系统（vip3-kj.kdzwy.com/accounting/index.html?dbId=…）点顶部菜单「录凭证」，或首页点「新增凭证」',
            '到达判据：hash 变为 #/voucher/voucher-add，页面出现凭证字 / 号 / 日期与摘要 / 科目 / 借方 / 贷方 / 合计',
            '核对默认值：凭证字「记」、期间「2026年第X期」、日期为期末日；与我的要求不符时先告诉我',
            '只按我明确交代的科目与金额录入，不要自己编分录',
            '保存或暂存前，一句话复述凭证日期、摘要、借贷合计',
          ],
        },
        {
          name: '工商年报总览',
          note: '申报状态变更属不可逆动作',
          steps: [
            'hover 左侧「工商外勤」（#nav-3），在浮层里用真实 click 点「工商年报总览」',
            '到达判据：面包屑出现「首页 / 工商年报总览」，筛选区出现「申报状态 / 申报截止日期 / 申报期 / 成立日期」',
            '年度默认 2025，按需筛申报状态（待申报 / 已申报 / 无需申报）与申报截止日期',
            '「确认已申报 / 无需申报 / 设置年报方式」会改申报状态，执行前用一句话确认对象',
            '需要台账时用「导出」，并如实汇报导出的条数',
          ],
        },
      ],
    }

    /** Copy for both baseline locales; the key sets must stay identical. */
    const COPY = {
      zh: {
        'type.label': '财务操作台',
        'panel.title': '财务操作台',
        'tag.page': '本地原型',
        'page.subtitle': '网站与账号集中维护，应用一键派发给 Agent 在右侧浏览器执行',
        'nav.workbench': '工作台',
        'nav.sites': '网站账号',
        'nav.apps': '应用',
        'nav.export': '导出数据',
        'nav.help': '使用说明',
        'kpi.accounts': '网站账号',
        'kpi.apps': '应用',
        'kpi.incomplete': '待完善',
        'kpi.incompleteHint': '缺少账号或密码',
        'kpi.dispatched': '7 天内派发',
        'kpi.dispatchedHint': '按应用最近派发统计',
        'chips.all': '全部分类',
        'search.placeholder': '搜索网站、账号、备注、应用…',
        'action.add': '新增记录',
        'action.newSession': '新建对话',
        'launch.title': '新建对话：先选择要做的事',
        'launch.hint': '每次都会新建对话，不复用正在看的会话。',
        'launch.emptyApps': '还没有应用，先在操作台里创建。',
        'launch.emptySites': '还没有网站账号，先在操作台里创建。',
        'launch.start': '开始',
        'toast.launchFailed': '无法新建对话，请稍后重试',
        'action.open': '打开',
        'action.copy': '复制',
        'action.edit': '编辑',
        'action.delete': '删除',
        'action.confirmDelete': '确认删除',
        'action.cancel': '取消',
        'action.save': '保存',
        'action.close': '关闭',
        'action.reveal': '显示',
        'action.hide': '隐藏',
        'action.run': '运行',
        'action.fill': '填入输入框',
        'action.fillHint': '只填入输入框、不发送，便于先审阅',
        'action.runHint': '切回对话并立即发送给 Agent，由它用右侧浏览器执行（不含密码）',
        'action.steps': '步骤',
        'action.hideSteps': '收起',
        'field.site': '网站',
        'field.account': '账号',
        'field.password': '密码',
        'field.note': '备注',
        'field.name': '名称',
        'field.url': '网址',
        'field.bind': '绑定账号',
        'field.steps': '步骤（每行一步）',
        'field.custom': '自定义网站',
        'field.customName': '网站名称',
        'dialog.addSite': '新增网站账号',
        'dialog.editSite': '编辑网站账号',
        'dialog.addApp': '新增应用',
        'dialog.editApp': '编辑应用',
        'dialog.kind.site': '网站账号',
        'dialog.kind.app': '应用',
        'dialog.needAccount': '请先在「网站账号」里新增一条记录，再创建应用。',
        'dialog.rebind': '原绑定账号已被删除，请重新选择绑定账号。',
        'col.site': '网站',
        'col.category': '分类',
        'col.account': '账号',
        'col.password': '密码',
        'col.note': '备注',
        'col.lastUsed': '最近使用',
        'col.actions': '操作',
        'col.app': '应用',
        'col.bound': '绑定账号',
        'col.steps': '步骤',
        'col.lastRun': '上次派发',
        'badge.incomplete': '待完善',
        'badge.steps': '{n} 步',
        'table.empty.sites': '还没有网站账号。点「新增」录入代账、税务或银行入口。',
        'table.empty.apps': '还没有应用。把常用流程拆成步骤并绑定账号。',
        'table.empty.search': '没有匹配的记录，换个关键词试试。',
        'table.count': '共 {n} 条',
        'status.local': '数据保存在本机浏览器',
        'tag.demo': '示例数据',
        'status.dispatched': '最近派发 {when}',
        'status.never': '尚无派发记录',
        'help.title': '使用说明',
        'help.body': '「运行」会切回当前对话并立即把指令发给 Agent，由它用右侧浏览器执行；「填入输入框」只填不发，便于先改再发。发送的指令不含密码，密码只留在本机面板里。输入框已有你写的文字时，两者都只追加、不自动发送。所有执行类操作都会先切回对话，因为右侧浏览器只认“屏幕上”的会话。',
        'meta.lastOpened': '最近打开 {when}',
        'meta.lastRun': '上次派发 {when}',
        'meta.never': '尚未使用',
        'run.notice': '这些步骤会随指令一起发给 Agent；执行进度请在对话里看。',
        'prompt.open': '请用右侧浏览器打开 {site}（{url}），账号：{account}。\n密码保存在本机的财务操作台里，需要时我单独提供。\n打开后简单说明登录页看到什么，等我决定下一步。',
        'prompt.run': '请用右侧浏览器打开 {site}（{url}），账号：{account}。\n密码保存在本机的财务操作台里，需要时我单独提供。\n然后按顺序执行「{app}」：\n{steps}\n遇到验证码或需要人工确认的步骤就停下来告诉我。',
        'toast.copied': '已复制{what}',
        'toast.copyFailed': '复制失败，请手动选取',
        'toast.emptyAccount': '这条记录还没有账号',
        'toast.emptyPassword': '这条记录还没有密码',
        'toast.saved': '已保存',
        'toast.deleted': '已删除',
        'toast.loadFailed': '本机数据无法读取，已按空列表打开',
        'toast.invalidSite': '请填写网站名称、网址和账号',
        'toast.invalidApp': '请填写应用名称、绑定账号，并至少写一步',
        'toast.boundMissing': '绑定的账号不存在，请先改绑',
        'toast.openFailed': '该网址不可用，请检查格式',
        'toast.navigationFailed': '无法切回对话，请手动打开会话后重试',
        'toast.deleteBound': '还有 {n} 个应用绑定此账号，请先改绑或删除这些应用',
        'toast.url.invalid': '这个地址无效或过长',
        'toast.url.protocol': '只支持 HTTP 和 HTTPS 地址',
        'toast.url.credentials': '地址不能包含用户名或密码',
        'toast.exported': '已导出 {name}',
        'toast.exportFailed': '导出失败，请重试',
        'toast.hostImported': '对话里创建的 {n} 个应用已同步进来',        'action.importSkill': '导入账无忧应用',
        'toast.skillImported': '已导入 {n} 个账无忧应用',
        'toast.skillUptodate': '账无忧应用已存在，未重复导入',
        'help.skill': '这些应用来自 zhangwuyou 技能（金蝶账无忧代账系统）：登录只认 mousedown 提交、服务管理列表 1366px 会把操作列裁掉、进账簿要先给 window.open 垫片。技能文件保持原样，不会被插件修改。',
        'help.relay': '输入框 relay 最近挂载：{when}（{state}）',
        'help.relayJob': '带任务',
        'help.relayIdle': '空转',
        'when.today': '今天',
        'when.yesterday': '昨天',
      },
      en: {
        'type.label': 'Finance console',
        'panel.title': 'Finance console',
        'tag.page': 'Local prototype',
        'page.subtitle': 'Keep sites and accounts in one place; dispatch an app to the Agent in the Sidebar browser',
        'nav.workbench': 'Workspace',
        'nav.sites': 'Site accounts',
        'nav.apps': 'Apps',
        'nav.export': 'Export data',
        'nav.help': 'How it works',
        'kpi.accounts': 'Site accounts',
        'kpi.apps': 'Apps',
        'kpi.incomplete': 'Incomplete',
        'kpi.incompleteHint': 'Missing account or password',
        'kpi.dispatched': 'Dispatched in 7 days',
        'kpi.dispatchedHint': 'By each app’s last dispatch',
        'chips.all': 'All categories',
        'search.placeholder': 'Search sites, accounts, notes, apps…',
        'action.add': 'Add record',
        'action.newSession': 'New conversation',
        'launch.title': 'New conversation: pick what to do',
        'launch.hint': 'Each choice starts a new Conversation; nothing is reused.',
        'launch.emptyApps': 'No apps yet; create one in the console.',
        'launch.emptySites': 'No site accounts yet; create one in the console.',
        'launch.start': 'Start',
        'toast.launchFailed': 'Could not start a new Conversation; retry',
        'action.open': 'Open',
        'action.copy': 'Copy',
        'action.edit': 'Edit',
        'action.delete': 'Delete',
        'action.confirmDelete': 'Confirm',
        'action.cancel': 'Cancel',
        'action.save': 'Save',
        'action.close': 'Close',
        'action.reveal': 'Show',
        'action.hide': 'Hide',
        'action.run': 'Run',
        'action.fill': 'Fill composer',
        'action.fillHint': 'Write the instruction into the composer without sending it, so you can review first',
        'action.runHint': 'Return to the Conversation and send it to the Agent at once; it drives the Sidebar browser (no password)',
        'action.steps': 'Steps',
        'action.hideSteps': 'Hide',
        'field.site': 'Site',
        'field.account': 'Account',
        'field.password': 'Password',
        'field.note': 'Note',
        'field.name': 'Name',
        'field.url': 'URL',
        'field.bind': 'Bound account',
        'field.steps': 'Steps (one per line)',
        'field.custom': 'Custom site',
        'field.customName': 'Site name',
        'dialog.addSite': 'New site account',
        'dialog.editSite': 'Edit site account',
        'dialog.addApp': 'New app',
        'dialog.editApp': 'Edit app',
        'dialog.kind.site': 'Site account',
        'dialog.kind.app': 'App',
        'dialog.needAccount': 'Add a site account first, then create an app.',
        'dialog.rebind': 'The bound account was deleted; choose another.',
        'col.site': 'Site',
        'col.category': 'Category',
        'col.account': 'Account',
        'col.password': 'Password',
        'col.note': 'Note',
        'col.lastUsed': 'Last used',
        'col.actions': 'Actions',
        'col.app': 'App',
        'col.bound': 'Bound account',
        'col.steps': 'Steps',
        'col.lastRun': 'Last dispatched',
        'badge.incomplete': 'Incomplete',
        'badge.steps': '{n} steps',
        'table.empty.sites': 'No site accounts yet. Choose Add to record a bookkeeping, tax, or bank entry point.',
        'table.empty.apps': 'No apps yet. Turn a routine into steps bound to an account.',
        'table.empty.search': 'Nothing matches. Try another keyword.',
        'table.count': '{n} rows',
        'status.local': 'Records stay in this browser',
        'tag.demo': 'Demo data',
        'status.dispatched': 'Last dispatch {when}',
        'status.never': 'No dispatch yet',
        'help.title': 'How it works',
        'help.body': 'Run returns to the current Conversation and sends the instruction to the Agent at once, which drives the Sidebar browser. Fill composer only writes it, so you can edit before sending. The instruction never carries the password: it stays in this panel. If the composer already has your own text, both actions append and never send on their own. Every executing action returns to the Conversation first, because the Sidebar browser acts on the Session on screen.',
        'meta.lastOpened': 'Last opened {when}',
        'meta.lastRun': 'Last dispatched {when}',
        'meta.never': 'Never used',
        'run.notice': 'These steps travel with the instruction; follow the progress in the Conversation.',
        'prompt.open': 'Open {site} ({url}) in the right Sidebar browser. Account: {account}.\nThe password stays in this browser\'s Finance console; ask me for it.\nThen describe what the login page shows and wait for my next step.',
        'prompt.run': 'Open {site} ({url}) in the right Sidebar browser. Account: {account}.\nThe password stays in this browser\'s Finance console; ask me for it.\nThen carry out "{app}" in order:\n{steps}\nStop and tell me if a captcha or a manual confirmation step appears.',
        'toast.copied': 'Copied {what}',
        'toast.copyFailed': 'Copy failed, select the text manually',
        'toast.emptyAccount': 'This record has no account',
        'toast.emptyPassword': 'This record has no password',
        'toast.saved': 'Saved',
        'toast.deleted': 'Deleted',
        'toast.loadFailed': 'Stored data could not be read; opened with an empty list',
        'toast.invalidSite': 'Fill in the site name, URL, and account',
        'toast.invalidApp': 'Fill in the app name, bound account, and at least one step',
        'toast.boundMissing': 'The bound account does not exist; rebind the app',
        'toast.openFailed': 'That URL is not usable; check its format',
        'toast.navigationFailed': 'Could not return to the Conversation; open a Session and try again',
        'toast.deleteBound': '{n} apps still use this account; rebind or delete them first',
        'toast.url.invalid': 'That address is invalid or too long',
        'toast.url.protocol': 'Only HTTP and HTTPS addresses are supported',
        'toast.url.credentials': 'An address cannot carry a user name or password',
        'toast.exported': 'Exported {name}',
        'toast.exportFailed': 'Export failed; try again',
        'toast.hostImported': 'Synced {n} app(s) created in the conversation',
        'action.importSkill': 'Import 账无忧 apps',
        'toast.skillImported': 'Imported {n} 账无忧 apps',
        'toast.skillUptodate': 'Those apps are already here; nothing was duplicated',        'help.skill': 'These apps come from the zhangwuyou skill (金蝶账无忧 bookkeeping): the login only accepts a mousedown submit, the 1366px service list clips its action column, and 进账簿 needs a window.open shim. The skill file itself stays untouched; the plugin never edits it.',
        'help.relay': 'Input relay last mounted: {when} ({state})',
        'help.relayJob': 'with a job',
        'help.relayIdle': 'idle',
        'when.today': 'today',
        'when.yesterday': 'yesterday',
      },
    }

    /* ------------------------------------------------------------------ */
    /* helpers                                                             */
    /* ------------------------------------------------------------------ */

    let uidCounter = 0

    function uid(prefix) {
      uidCounter += 1
      return prefix + '-' + Date.now().toString(36) + '-' + uidCounter.toString(36)
    }

    function fill(text, vars) {
      if (vars === undefined) return text
      return String(text).replace(/\{(\w+)\}/g, (whole, key) => (
        vars[key] === undefined ? whole : String(vars[key])
      ))
    }

    /** Resolve one copy key through the locale service, falling back to the shipped Chinese text. */
    function resolveCopy(ctx, key, vars) {
      let raw
      try {
        raw = ctx.locale.bind(NAMESPACE)(key)
      } catch (error) {
        raw = undefined
      }
      if (typeof raw !== 'string' || raw === '' || raw === key) raw = COPY.zh[key] || key
      return fill(raw, vars)
    }

    function hostOf(url) {
      try {
        return new URL(url).host
      } catch (error) {
        return url
      }
    }

    function normalizeUrl(value) {
      const text = String(value || '').trim()
      if (text === '') return ''
      return /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : 'https://' + text
    }

    /**
     * Reject what the Sidebar browser rejects, before the record is stored.
     * The Browser owns the authoritative wording; these are its rules.
     * @param value - the address as typed.
     * @returns the offending rule, or `''` when the address is acceptable.
     */
    function urlProblem(value) {
      let parsed
      try {
        parsed = new URL(normalizeUrl(value))
      } catch (error) {
        return 'invalid'
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'protocol'
      if (parsed.username !== '' || parsed.password !== '') return 'credentials'
      if (parsed.hostname === '') return 'invalid'
      return ''
    }

    function presetOf(siteId) {
      for (const preset of PRESETS) if (preset.id === siteId) return preset
      return undefined
    }

    function brandOf(entry) {
      const preset = presetOf(entry.siteId)
      if (preset !== undefined) return preset.brand
      let hash = 0
      for (const ch of String(entry.name || '')) hash = (hash * 31 + ch.codePointAt(0)) % 9973
      return PALETTE[hash % PALETTE.length]
    }

    function initialOf(name) {
      const chars = Array.from(String(name || '?').trim())
      return chars.length > 0 ? chars[0] : '?'
    }

    function maskSecret(secret) {
      const length = String(secret || '').length
      return '\u2022'.repeat(Math.max(6, Math.min(12, length || 6)))
    }

    function pad2(value) {
      return value < 10 ? '0' + value : String(value)
    }

    function formatWhen(ts, t) {
      if (!ts) return ''
      const date = new Date(ts)
      if (Number.isNaN(date.getTime())) return ''
      const now = new Date()
      const clock = pad2(date.getHours()) + ':' + pad2(date.getMinutes())
      if (date.toDateString() === now.toDateString()) return t('when.today') + ' ' + clock
      const yesterday = new Date(now.getTime() - 86400000)
      if (date.toDateString() === yesterday.toDateString()) return t('when.yesterday') + ' ' + clock
      return (date.getMonth() + 1) + '-' + pad2(date.getDate()) + ' ' + clock
    }

    function sortEntries(entries) {
      return entries.slice().sort((left, right) => {
        const leftIndex = CATEGORIES.indexOf(left.category)
        const rightIndex = CATEGORIES.indexOf(right.category)
        const leftRank = leftIndex < 0 ? CATEGORIES.length : leftIndex
        const rightRank = rightIndex < 0 ? CATEGORIES.length : rightIndex
        if (leftRank !== rightRank) return leftRank - rightRank
        return String(left.name).localeCompare(String(right.name), 'zh-Hans-CN')
      })
    }

    /* ------------------------------------------------------------------ */
    /* storage                                                             */
    /* ------------------------------------------------------------------ */

    function demoStore() {
      const now = Date.now()
      const kdzwy = {
        id: 'site-demo-kdzwy', siteId: 'kdzwy', name: '金蝶账无忧', url: 'https://vip3.kdzwy.com/guanjia',
        category: '代账软件', account: '13800138000', password: 'Demo@2026', note: '代账主管账号 · 管理 32 套账',
        createdAt: now, updatedAt: now, lastOpenedAt: now - 5400000,
      }
      const etax = {
        id: 'site-demo-etax', siteId: 'etax', name: '电子税务局', url: 'https://etax.chinatax.gov.cn',
        category: '电子税务', account: '91330100MA2A1B2C3D', password: 'Tax@2026demo', note: '企业业务 · 需短信验证',
        createdAt: now, updatedAt: now, lastOpenedAt: now - 172800000,
      }
      const icbc = {
        id: 'site-demo-icbc', siteId: 'icbc', name: '工商银行企业网银', url: 'https://corporbank.icbc.com.cn',
        category: '银行网银', account: '62220202008888', password: 'IcbcDemo#88', note: '基本户 · 按月导出流水与回单',
        createdAt: now, updatedAt: now, lastOpenedAt: 0,
      }
      return {
        version: STORE_VERSION,
        entries: [kdzwy, etax, icbc],
        apps: [
          {
            id: 'app-demo-close', name: '月度结账', entryId: kdzwy.id, note: '每月 1–5 日',
            createdAt: now, updatedAt: now, lastRunAt: now - 86400000,
            steps: ['登录账无忧并进入工作台', '按客户编号打开账套', '核对银行流水与期末余额', '生成记账凭证', '结转损益并完成结账', '导出资产负债表与利润表'],
          },
          {
            id: 'app-demo-vat', name: '增值税申报', entryId: etax.id, note: '申报期内完成',
            createdAt: now, updatedAt: now, lastRunAt: 0,
            steps: ['登录电子税务局（企业业务）', '选择申报属期', '填写增值税附列资料', '核对进项与销项税额', '提交申报并核对回执', '完成税款扣缴'],
          },
          {
            id: 'app-demo-bank', name: '流水与回单下载', entryId: icbc.id, note: '月末批量导出',
            createdAt: now, updatedAt: now, lastRunAt: now - 259200000,
            steps: ['登录企业网银', '选择基本户账户', '设置流水起止日期', '导出 Excel 流水', '勾选回单并下载'],
          },
        ],
      }
    }

    function normalizeStore(raw) {
      const entries = []
      const apps = []
      if (raw && Array.isArray(raw.entries)) {
        for (const item of raw.entries) {
          if (!item || typeof item !== 'object') continue
          entries.push({
            id: String(item.id || uid('site')),
            siteId: String(item.siteId || 'custom'),
            name: String(item.name || ''),
            url: normalizeUrl(item.url || ''),
            category: String(item.category || '其他'),
            account: String(item.account || ''),
            password: String(item.password || ''),
            note: String(item.note || ''),
            createdAt: Number(item.createdAt) || 0,
            updatedAt: Number(item.updatedAt) || 0,
            lastOpenedAt: Number(item.lastOpenedAt) || 0,
          })
        }
      }
      if (raw && Array.isArray(raw.apps)) {
        for (const item of raw.apps) {
          if (!item || typeof item !== 'object') continue
          apps.push({
            id: String(item.id || uid('app')),
            name: String(item.name || ''),
            entryId: String(item.entryId || ''),
            note: String(item.note || ''),
            steps: Array.isArray(item.steps) ? item.steps.map((step) => String(step)).filter((step) => step !== '') : [],
            createdAt: Number(item.createdAt) || 0,
            updatedAt: Number(item.updatedAt) || 0,
            lastRunAt: Number(item.lastRunAt) || 0,
          })
        }
      }
      return { version: STORE_VERSION, entries, apps }
    }

    /** Set when stored records exist but cannot be read; the page reports it once. */
    let loadIssue = false

    function loadStore() {
      let raw = null
      try {
        raw = window.localStorage.getItem(STORE_KEY)
      } catch (error) {
        raw = null
      }
      if (raw === null) return demoStore()
      try {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.entries)) return normalizeStore(parsed)
      } catch (error) {
        /* A corrupt record is reported rather than silently replaced by demo data. */
      }
      loadIssue = true
      return { version: STORE_VERSION, entries: [], apps: [] }
    }

    function saveStore(state) {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(state))
      } catch (error) {
        /* Storage may be unavailable; the session keeps working in memory. */
      }
    }

    /** Rewrite one stored record outside React, for a result the page can no longer see. */
    function patchStored(list, id, patch) {
      if (typeof id !== 'string' || id === '') return
      const next = loadStore()
      const items = list === 'entries' ? next.entries : next.apps
      let changed = false
      for (const item of items) {
        if (item.id !== id) continue
        Object.assign(item, patch)
        changed = true
      }
      if (changed) saveStore(next)
    }

    /**
     * Merge the apps the Agent created in chat into one store. The Host keeps the
     * queue; this browser remembers which queue ids it already took, so a merge is
     * idempotent and a deleted app does not come back.
     * @returns the merged store, how many apps it added, and the ids consumed.
     */
    function mergeHostApps(store, incoming) {
      const next = { version: store.version, entries: store.entries.slice(), apps: store.apps.slice() }
      const now = Date.now()
      let added = 0
      for (const item of incoming) {
        if (item === null || item === undefined) continue
        if (typeof item.name !== 'string' || item.name === '') continue
        if (!Array.isArray(item.steps) || item.steps.length === 0) continue
        if (next.apps.some((app) => app.name === item.name)) continue
        const siteName = typeof item.siteName === 'string' ? item.siteName.trim() : ''
        let entry = siteName === '' ? undefined : next.entries.filter((row) => row.name === siteName)[0]
        if (entry === undefined) {
          entry = {
            id: uid('site'),
            siteId: 'custom',
            name: siteName === '' ? item.name : siteName,
            url: normalizeUrl(typeof item.siteUrl === 'string' ? item.siteUrl : ''),
            category: '其他',
            account: typeof item.account === 'string' ? item.account : '',
            password: '',
            note: '在对话里创建',
            createdAt: now,
            updatedAt: now,
            lastOpenedAt: 0,
          }
          next.entries.push(entry)
        }
        next.apps.push({
          id: uid('app'),
          name: item.name,
          entryId: entry.id,
          steps: item.steps.map((step) => String(step)).filter((step) => step !== '').slice(0, 40),
          note: typeof item.note === 'string' ? item.note : '',
          createdAt: now,
          updatedAt: now,
          lastRunAt: 0,
        })
        added += 1
      }
      return { store: next, added }
    }

    /**
     * Merge the bundled skill apps into one store: one site record for 金蝶账无忧
     * (reused when it already exists) and one app per routine, never duplicated
     * by app name. The source skill file is not touched.
     * @returns the merged store and how many apps it added.
     */
    function importSkillApps(store) {
      const next = { version: store.version, entries: store.entries.slice(), apps: store.apps.slice() }
      const now = Date.now()
      const template = SKILL_APP_TEMPLATE
      let entry = next.entries.filter((item) => item.siteId === template.site.siteId)[0]
      if (entry === undefined) {
        entry = {
          id: uid('site'),
          siteId: template.site.siteId,
          name: template.site.name,
          url: template.site.url,
          category: template.site.category,
          account: '',
          password: '',
          note: template.site.note,
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: 0,
        }
        next.entries.push(entry)
      }
      let added = 0
      for (const app of template.apps) {
        if (next.apps.some((item) => item.name === app.name)) continue
        next.apps.push({
          id: uid('app'),
          name: app.name,
          entryId: entry.id,
          steps: app.steps.slice(),
          note: app.note,
          createdAt: now,
          updatedAt: now,
          lastRunAt: 0,
        })
        added += 1
      }
      return { store: next, added }
    }

    /* ------------------------------------------------------------------ */
    /* handing work to the Conversation                                    */
    /* ------------------------------------------------------------------ */

    /**
     * Jobs the console hands to the Conversation. A global main panel owns no
     * Session binding, so the page queues a job, returns to the Conversation,
     * and the relay mounted under the composer drains the queue there — where
     * `inputActions` and the Sidebar browser actually exist.
     *
     * Only a relay draining on mount consumes a job: a Conversation already on
     * screen while the console is visible (a floating chat tab) must not steal
     * work meant for the Conversation the page is about to show.
     */
    const outbox = { jobs: [] }

    /** Queue one job for the Conversation that mounts next; the job is returned so a failed launch can retract it. */
    function enqueueJob(job) {
      const queued = Object.assign({ at: Date.now() }, job)
      outbox.jobs.push(queued)
      return queued
    }

    /** The instruction one app hands to the Agent: the site, its account, and numbered steps. */
    function buildPrompt(t, entry, app) {
      const steps = app.steps.map((step, index) => (index + 1) + '. ' + step).join('\n')
      return t('prompt.run', {
        app: app.name,
        site: entry.name,
        url: entry.url,
        account: entry.account === '' ? '-' : entry.account,
        steps,
      })
    }

    /** The instruction that only opens one site, without running a routine. */
    function buildOpenPrompt(t, entry) {
      return t('prompt.open', {
        site: entry.name,
        url: entry.url,
        account: entry.account === '' ? '-' : entry.account,
      })
    }

    /**
     * Start a brand-new Conversation for one task. The console never reuses a
     * Session: every dispatch is its own Conversation, primed with the
     * instruction, and queued so the relay sends it there.
     * @returns whether the Host accepted the creation.
     */
    function launchTask(ctx, t, options) {
      const entry = options.entry
      if (entry === undefined || entry === null) return false
      const text = options.mode === 'open' ? buildOpenPrompt(t, entry) : buildPrompt(t, entry, options.app)
      // 'fill' leaves the primed draft for the person to send.
      let queued
      if (options.mode !== 'fill') {
        queued = enqueueJob({
          kind: 'send',
          text,
          url: options.mode === 'open' ? entry.url : '',
          appId: options.app !== undefined ? options.app.id : '',
        })
      }
      try {
        ctx.uiWorkspace.startSession(undefined, { prompt: text, whenDraftExists: 'replace' })
      } catch (error) {
        // No new Conversation: retract the job so nothing lands in the one on screen.
        if (queued !== undefined) outbox.jobs = outbox.jobs.filter((job) => job !== queued)
        return false
      }
      if (options.mode === 'open') patchStored('entries', entry.id, { lastOpenedAt: Date.now() })
      else if (options.app !== undefined && options.mode === 'run') patchStored('apps', options.app.id, { lastRunAt: Date.now() })
      return true
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch (error) {
        /* Fall through to the selection path. */
      }
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(area)
        return ok
      } catch (error) {
        return false
      }
    }

    /* ------------------------------------------------------------------ */
    /* styles                                                              */
    /* ------------------------------------------------------------------ */

    const STYLE_TEXT = `
.fc-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;container-type:inline-size}
.fc-topbar{flex:0 0 auto;display:flex;align-items:center;gap:14px;min-height:56px;padding:0 20px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);box-sizing:border-box}
.fc-topbar-left{display:flex;align-items:center;gap:10px;min-width:0}
.fc-mark{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:7px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-brand-primary);flex:0 0 auto}
.fc-headtext{display:flex;flex-direction:column;min-width:0;line-height:1.35}
.fc-title{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;white-space:nowrap}
.fc-env{font-size:10px;font-weight:500;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l1);border-radius:4px;padding:0 4px;line-height:16px}
.fc-subtitle{font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fc-topbar-right{margin-left:auto;display:flex;align-items:center;gap:8px;flex:0 0 auto}
.fc-search{position:relative;display:flex;align-items:center}
.fc-search-mark{position:absolute;left:9px;font-size:12px;color:var(--dsw-alias-label-secondary);pointer-events:none}
.fc-search input{width:236px;height:30px;padding:0 10px 0 26px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:inherit;font:inherit;font-size:12.5px}
.fc-search input:focus-visible{outline:2px solid var(--dsw-alias-border-selected);outline-offset:-1px}
.fc-layout{flex:1 1 auto;display:flex;min-height:0}
.fc-nav{flex:0 0 190px;display:flex;flex-direction:column;gap:16px;padding:12px 10px;overflow:auto;border-right:1px solid var(--dsw-alias-border-l1);background:var(--dsw-specific-sidebar-fill)}
.fc-nav-group{display:flex;flex-direction:column;gap:2px}
.fc-nav-label{padding:0 8px 4px;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
.fc-nav-item{display:flex;align-items:center;gap:8px;height:30px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;text-align:left;cursor:pointer;width:100%}
.fc-nav-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
.fc-nav-item[aria-current="true"]{background:var(--dsw-alias-button-ghost-active-fill);box-shadow:inset 0 0 0 1px var(--dsw-alias-button-ghost-active-border);font-weight:600}
.fc-nav-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.fc-nav-count{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.fc-nav-icon{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:18px;height:18px;color:var(--dsw-alias-label-secondary)}
.fc-nav-item:hover .fc-nav-icon{color:var(--dsw-alias-label-primary)}
/* The one primary action of the console lives here, in the workbench group. */
.fc-nav-item-primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:600}
.fc-nav-item-primary:hover{background:var(--dsw-alias-button-primary-hover);color:var(--dsw-alias-label-primary-foreground)}
.fc-nav-item-primary .fc-nav-icon{color:inherit}
.fc-nav-item-primary[aria-current="true"]{box-shadow:none}
/* Narrow screens replace the nav column with this strip. */
.fc-tabs{display:none;align-items:center;gap:6px;flex-wrap:wrap}
.fc-tab{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;white-space:nowrap;cursor:pointer}
.fc-tab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.fc-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.fc-tab[aria-current="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);font-weight:600}
.fc-tab-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:600}
.fc-tab-primary:hover{background:var(--dsw-alias-button-primary-hover);color:var(--dsw-alias-label-primary-foreground)}
.fc-tab-count{font-size:11px;opacity:.75;font-variant-numeric:tabular-nums}
.fc-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:12px;padding:16px 20px 18px;overflow:auto}
.fc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(146px,1fr));gap:10px}
.fc-kpi{display:flex;flex-direction:column;gap:1px;min-width:0;padding:9px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1)}
.fc-kpi-label{font-size:11px;color:var(--dsw-alias-label-secondary)}
.fc-kpi-value{font-size:19px;font-weight:600;line-height:1.25;font-variant-numeric:tabular-nums}
.fc-kpi-hint{font-size:10.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fc-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.fc-chips{display:flex;flex-wrap:wrap;gap:6px;min-width:0}
.fc-chip{height:26px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.fc-chip:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.fc-chip[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);font-weight:600}
.fc-chip:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.fc-toolbar-meta{margin-left:auto;font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.fc-table-wrap{border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);overflow:auto;overscroll-behavior:contain}
.fc-table{width:100%;min-width:520px;border-collapse:separate;border-spacing:0;font-size:12.5px}
.fc-table thead th{position:sticky;top:0;z-index:1;padding:7px 12px;text-align:left;font-size:11px;font-weight:500;letter-spacing:.02em;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover);border-bottom:1px solid var(--dsw-alias-border-l1);white-space:nowrap}
.fc-table thead th.fc-th-actions{text-align:right}
/* The action column never leaves the viewport: it sticks to the table's right edge. */
.fc-table thead th.fc-th-actions{position:sticky;right:0;z-index:2;background:var(--dsw-alias-interactive-bg-hover);box-shadow:inset 1px 0 0 var(--dsw-alias-border-l1)}
.fc-table tbody td.fc-cell-actions{position:sticky;right:0;z-index:1;background:var(--dsw-alias-bg-layer-1);box-shadow:inset 1px 0 0 var(--dsw-alias-border-l1)}
.fc-row:hover>td.fc-cell-actions{background:var(--dsw-alias-interactive-bg-hover)}
.fc-row[data-recent="true"]>td.fc-cell-actions{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-layer-1))}
.fc-table tbody td{padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle}
.fc-table tbody tr:last-child td{border-bottom:0}
.fc-row:hover>td{background:var(--dsw-alias-interactive-bg-hover)}
.fc-row[data-recent="true"]>td{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}
.fc-cell-site{display:flex;align-items:center;gap:8px;min-width:0}
.fc-avatar{width:24px;height:24px;flex:0 0 auto;border-radius:6px;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary-foreground);font-size:11px;font-weight:700}
.fc-cell-id{display:flex;flex-direction:column;min-width:0;line-height:1.35}
.fc-site-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fc-site-host{font-size:11px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fc-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;font-variant-numeric:tabular-nums}
.fc-cell-account{display:flex;align-items:center;gap:6px;min-width:0}
.fc-cell-pass{display:flex;align-items:center;gap:4px;min-width:0}
.fc-clip{max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fc-note{display:block;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.fc-time{white-space:nowrap;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
/* Second-line copy of what the hidden columns carry, shown only where they are hidden. */
.fc-cell-meta{display:none;align-items:center;gap:6px;min-width:0;font-size:11px;line-height:1.35;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fc-meta-cat{display:none;height:15px;padding:0 5px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;line-height:13px;flex:0 0 auto}
.fc-meta-time{display:none;overflow:hidden;text-overflow:ellipsis}
.fc-cell-actions{text-align:right;white-space:nowrap}
.fc-actions{display:inline-flex;align-items:center;gap:4px;justify-content:flex-end}
.fc-tag{display:inline-flex;align-items:center;height:18px;padding:0 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.fc-tag-warn{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.fc-steps-row>td{background:var(--dsw-alias-bg-base);padding:10px 12px 12px}
.fc-steps{display:flex;flex-direction:column;gap:5px;margin:0;padding:0;list-style:none}
.fc-step{display:flex;align-items:flex-start;gap:8px;font-size:12.5px;color:var(--dsw-alias-label-primary)}
.fc-step-no{flex:0 0 auto;width:18px;height:18px;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:10.5px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover);font-variant-numeric:tabular-nums}
.fc-steps-note{margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.fc-empty{padding:34px 16px;text-align:center;font-size:12.5px;color:var(--dsw-alias-label-secondary);display:flex;flex-direction:column;align-items:center;gap:10px}
.fc-help{border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);padding:11px 13px;display:flex;flex-direction:column;gap:4px}
.fc-help-title{font-size:12px;font-weight:600}
.fc-help-body{font-size:12px;line-height:1.75;color:var(--dsw-alias-label-secondary)}
.fc-statusbar{flex:0 0 auto;display:flex;align-items:center;gap:14px;padding:8px 20px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11.5px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-base)}
.fc-statusbar-spacer{flex:1 1 auto}
.fc-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.2;cursor:pointer;white-space:nowrap}
.fc-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.fc-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.fc-btn:disabled{opacity:.5;cursor:not-allowed}
.fc-btn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:600}
.fc-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.fc-btn-sm{height:24px;padding:0 8px;font-size:11.5px;border-radius:5px}
.fc-btn-quiet{height:24px;padding:0 6px;border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px}
.fc-btn-quiet:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.fc-btn-danger{height:24px;padding:0 6px;border-color:transparent;background:transparent;color:var(--dsw-alias-state-error-primary);font-size:11.5px}
.fc-btn-danger:hover{background:var(--dsw-alias-interactive-bg-hover)}
.fc-btn-danger[data-armed="true"]{background:var(--dsw-alias-interactive-bg-hover-danger);font-weight:600;box-shadow:inset 0 0 0 1px var(--dsw-alias-state-error-primary)}
.fc-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:16px;z-index:30;display:flex;align-items:center;gap:7px;max-width:min(600px,88%);padding:8px 13px;border-radius:8px;background:var(--dsw-alias-toast-bg);color:var(--dsw-alias-toast-label);box-shadow:var(--dsw-shadow-lv3);font-size:12px}
.fc-overlay{position:absolute;inset:0;z-index:20;display:flex;align-items:flex-start;justify-content:center;padding:24px 14px;overflow:auto;background:var(--dsw-alias-bg-mask-1)}
.fc-modal{width:100%;max-width:440px;display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--dsw-alias-border-l3);border-radius:12px;background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-shadow-lv3)}
.fc-modal-head{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
.fc-modal-close{margin-left:auto;width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font:inherit;font-size:14px;line-height:1}
.fc-modal-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.fc-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);align-self:flex-start}
.fc-seg-btn{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.2;padding:4px 10px;border-radius:5px;cursor:pointer;white-space:nowrap}
.fc-seg-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.fc-seg-btn[aria-pressed="true"]{background:var(--dsw-alias-button-ghost-active-fill);box-shadow:inset 0 0 0 1px var(--dsw-alias-button-ghost-active-border);color:var(--dsw-alias-label-primary);font-weight:600}
.fc-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.fc-field-label{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.fc-input,.fc-select,.fc-textarea{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:inherit;font:inherit;font-size:12.5px}
.fc-input:focus-visible,.fc-select:focus-visible,.fc-textarea:focus-visible{outline:2px solid var(--dsw-alias-border-selected);outline-offset:-1px}
.fc-input[aria-invalid="true"],.fc-select[aria-invalid="true"],.fc-textarea[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary)}
.fc-input-row{display:flex;align-items:center;gap:4px}
.fc-input-row>.fc-input{flex:1 1 auto}
.fc-textarea{min-height:80px;resize:vertical;line-height:1.5}
.fc-form-row{display:flex;gap:8px}
.fc-form-row>*{flex:1 1 0;min-width:0}
.fc-modal-foot{display:flex;justify-content:flex-end;gap:8px;padding-top:2px}
.fc-err{font-size:11.5px;color:var(--dsw-alias-state-error-primary)}
.fc-launch-list{display:flex;flex-direction:column;gap:1px;max-height:280px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;padding:4px}
.fc-launch-item{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;text-align:left;cursor:pointer}
.fc-launch-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
.fc-launch-item[aria-pressed="true"]{background:var(--dsw-alias-button-ghost-active-fill);box-shadow:inset 0 0 0 1px var(--dsw-alias-button-ghost-active-border)}
.fc-launch-item small{margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:10.5px}
.fc-notice{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
/* Responsive: the page is a container, so these react to the column the console got,
   not to the window, and they stay correct whether or not a Sidebar is open. */
@container (max-width:1180px){.fc-table .fc-col-note{display:none}}
@container (max-width:1060px){.fc-table .fc-col-last{display:none}.fc-cell-meta{display:flex}.fc-meta-time{display:inline}}
@container (max-width:1020px){
  .fc-nav{flex-basis:64px;padding:10px 6px}
  .fc-nav-label{display:none}
  .fc-nav-item{justify-content:center;gap:0;padding:0}
  .fc-nav-item>span.fc-nav-text{display:none}
  .fc-nav-item>span.fc-nav-count{display:none}
}
@container (max-width:960px){.fc-table .fc-col-category{display:none}.fc-meta-cat{display:inline-block}}
@container (max-width:860px){.fc-nav{display:none}.fc-tabs{display:flex}.fc-subtitle{display:none}.fc-search input{width:170px}.fc-main{padding:12px 14px 16px}}
@container (max-width:660px){
  .fc-search{display:none}
  .fc-topbar{min-height:48px;padding:0 12px;gap:8px}
  .fc-btn-label{display:none}
  .fc-kpis{grid-template-columns:repeat(auto-fit,minmax(118px,1fr))}
  .fc-kpi-value{font-size:17px}
  .fc-main{gap:10px;padding:10px 12px 14px}
  .fc-statusbar{flex-wrap:wrap;row-gap:2px;padding:8px 12px}
}
`

    /* ------------------------------------------------------------------ */
    /* glyphs                                                              */
    /* ------------------------------------------------------------------ */

    /** Window-plus-lock mark: a web page whose contents are credentials. */
    function MarkGlyph(props) {
      const size = props && typeof props.size === 'number' ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', fill: 'none',
        stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', style: { display: 'block' },
      },
        h('rect', { x: 6.5, y: 7.5, width: 23, height: 21, rx: 3 }),
        h('path', { d: 'M6.5 13.4h23', strokeWidth: 2 }),
        h('rect', { x: 14.6, y: 20.1, width: 10.2, height: 6.6, rx: 1.7, strokeWidth: 2.1 }),
        h('path', { d: 'M17.1 20.1v-1.4a2.7 2.7 0 0 1 5.4 0v1.4', strokeWidth: 2.1 }))
    }

    /** The left-column glyph: the same subject at 24 units. */
    function PanelGlyph(props) {
      const size = props && typeof props.size === 'number' ? props.size : 18
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', style: { display: 'block' },
      },
        h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 2.2 }),
        h('path', { d: 'M3.5 9h17' }),
        h('rect', { x: 10.4, y: 13.2, width: 7, height: 4.4, rx: 1.2, strokeWidth: 1.5 }),
        h('path', { d: 'M12.2 13.2v-1a1.8 1.8 0 0 1 3.6 0v1', strokeWidth: 1.5 }))
    }

    function PlusGlyph() {
      return h('svg', {
        width: 11, height: 11, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': 'true', style: { display: 'block' },
      },
        h('path', { d: 'M6 1.6v8.8M1.6 6h8.8' }))
    }

    /** The apps nav glyph: an ordered routine. */
    function StepsGlyph() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': 'true', style: { display: 'block' },
      },
        h('path', { d: 'M7.5 5.2h9M7.5 10h9M7.5 14.8h6' }),
        h('circle', { cx: 3.6, cy: 5.2, r: 1.1, strokeWidth: 1.2 }),
        h('circle', { cx: 3.6, cy: 10, r: 1.1, strokeWidth: 1.2 }),
        h('circle', { cx: 3.6, cy: 14.8, r: 1.1, strokeWidth: 1.2 }))
    }

    /* ------------------------------------------------------------------ */
    /* relay under the composer                                            */
    /* ------------------------------------------------------------------ */

    /**
     * The dispatch one Conversation is carrying out: claimed by the relay of the
     * Conversation that appears right after the click, then finished there.
     */
    let relayJob = null

    /**
     * The relay the console hands its work to. It lives inside the Conversation,
     * the only place where the composer (`inputActions`) and a mounted Sidebar
     * browser exist; it renders nothing.
     *
     * The editor's `setDraft` lands asynchronously, so the send is deferred and
     * retried once: submitting in the same tick as the write would read an empty
     * draft and do nothing, which is exactly the "you still have to press send"
     * symptom.
     */
    function createComposerRelay(ctx) {
      return function FinanceRelay(props) {
        const inputActions = props !== null && props !== undefined ? props.inputActions : undefined
        const useInputHook = props !== null && props !== undefined && typeof props.useInput === 'function'
          ? props.useInput
          : () => ''
        const draft = useInputHook((state) => (state !== null && state !== undefined && typeof state.draft === 'string' ? state.draft : ''))
        const draftRef = React.useRef('')
        draftRef.current = typeof draft === 'string' ? draft : ''

        useEffect(() => {
          if (relayJob === null) {
            const now = Date.now()
            outbox.jobs = outbox.jobs.filter((job) => job !== null && job !== undefined && now - job.at <= 8000)
            if (outbox.jobs.length === 0) return
            relayJob = outbox.jobs.shift()
          }
          const job = relayJob
          relayJob = null
          // A tiny probe the console's help panel shows, so "did the relay mount?" is answerable.
          try {
            window.localStorage.setItem(RELAY_PROBE_KEY, JSON.stringify({
              at: Date.now(),
              state: job === null || job === undefined ? 'idle' : 'job',
            }))
          } catch (error) {
            /* Diagnostics are best-effort. */
          }
          if (job === null || job === undefined) return
          // The page in the Sidebar first, when the instruction names one.
          if (typeof job.url === 'string' && job.url !== '') {
            try {
              ctx.sidebarRight.openTab('browser', { params: { url: job.url } })
            } catch (error) {
              /* The instruction still goes out when the Sidebar is not ready. */
            }
          }
          if (job.kind === 'open') {
            patchStored('entries', job.entryId, { lastOpenedAt: Date.now() })
            return
          }
          if (typeof job.text !== 'string') return
          if (inputActions === undefined || inputActions === null || typeof inputActions.setDraft !== 'function') return
          try {
            inputActions.setDraft(job.text)
          } catch (error) {
            return
          }
          if (job.kind === 'fill') return
          const instruction = job.text.trim()
          // 'fill' stops here; everything else sends once the write has landed.
          setTimeout(() => {
            try {
              inputActions.submit()
            } catch (error) {
              /* The retry below covers it. */
            }
          }, 360)
          setTimeout(() => {
            const current = draftRef.current.trim()
            if (current === instruction) {
              try {
                inputActions.submit()
              } catch (error) {
                /* Give up quietly; the draft is still in front of the person. */
              }
              return
            }
            if (current === '') {
              // The composer emptied: the message went out.
              patchStored('apps', job.appId, { lastRunAt: Date.now() })
            }
          }, 1000)
        }, [])

        return null
      }
    }

    /* ------------------------------------------------------------------ */
    /* new-Conversation dialog                                             */
    /* ------------------------------------------------------------------ */

    /**
     * The console's own new-Conversation entry: choose a site account or an app
     * first; the choice becomes a brand-new Conversation with its instruction.
     * @param props - `{ t, sites, apps, onClose, onStart }`.
     */
    function NewSessionDialog(props) {
      const t = props.t
      const [kind, setKind] = useState(props.apps.length > 0 ? 'app' : 'site')
      const [targetId, setTargetId] = useState('')
      const list = kind === 'app' ? props.apps : props.sites

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          props.onClose()
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [])

      return h('div', {
        className: 'fc-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose() },
      },
        h('div', { className: 'fc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fc-new-title' },
          h('div', { className: 'fc-modal-head' },
            h('span', { style: { color: 'var(--dsw-alias-brand-primary)', display: 'inline-flex' } }, h(MarkGlyph, { size: 15 })),
            h('span', { id: 'fc-new-title' }, t('launch.title')),
            h('button', {
              type: 'button', className: 'fc-modal-close', 'aria-label': t('action.close'),
              onClick: props.onClose,
            }, '\u00d7')),
          h('div', { className: 'fc-seg', role: 'group' },
            h('button', {
              type: 'button', className: 'fc-seg-btn', 'aria-pressed': kind === 'app',
              onClick: () => { setKind('app'); setTargetId('') },
            }, t('nav.apps')),
            h('button', {
              type: 'button', className: 'fc-seg-btn', 'aria-pressed': kind === 'site',
              onClick: () => { setKind('site'); setTargetId('') },
            }, t('nav.sites'))),
          h('div', { className: 'fc-launch-list' },
            list.length === 0
              ? h('div', { className: 'fc-empty' }, h('span', null, kind === 'app' ? t('launch.emptyApps') : t('launch.emptySites')))
              : list.map((item) => h('button', {
                key: item.id, type: 'button', className: 'fc-launch-item', 'aria-pressed': targetId === item.id,
                onClick: () => setTargetId(item.id),
              }, h('span', null, item.name), h('small', null, item.sub)))),
          h('div', { className: 'fc-notice' }, t('launch.hint')),
          h('div', { className: 'fc-modal-foot' },
            h('button', { type: 'button', className: 'fc-btn', onClick: props.onClose }, t('action.cancel')),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-primary', disabled: targetId === '',
              onClick: () => props.onStart({ kind, id: targetId }),
            }, t('launch.start')))))
    }

    /* ------------------------------------------------------------------ */
    /* form dialog                                                         */
    /* ------------------------------------------------------------------ */

    /**
     * Add/edit sheet for one site account or one app.
     * @param props - `{ t, mode, initial, entryOptions, onClose, onSubmit }`.
     */
    function FinanceDialog(props) {
      const t = props.t
      const initial = props.initial
      const onClose = props.onClose
      const [form, setForm] = useState(initial)
      const [error, setError] = useState('')
      const [showSecret, setShowSecret] = useState(false)
      const formRef = React.useRef(null)

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [onClose])

      // Remember where focus came from so closing returns it to the trigger.
      useEffect(() => {
        const previous = document.activeElement
        return () => {
          if (previous !== null && previous !== undefined && typeof previous.focus === 'function') previous.focus()
        }
      }, [])

      useEffect(() => {
        const node = formRef.current
        if (node === null) return
        const first = node.querySelector('input,select,textarea')
        if (first !== null && typeof first.focus === 'function') first.focus()
      }, [])

      const patch = (next) => setForm((prev) => Object.assign({}, prev, next))

      const switchKind = (kind) => {
        if (props.mode !== 'add' || form.kind === kind) return
        setError('')
        if (kind === 'app') {
          const boundId = props.entryOptions.length > 0 ? props.entryOptions[0].id : ''
          setForm({ kind: 'app', name: '', entryId: boundId, stepsText: '', note: '' })
          return
        }
        const preset = PRESETS[0]
        setForm({
          kind: 'site', siteId: preset.id, name: preset.name, url: preset.url, category: preset.category,
          account: '', password: '', note: '',
        })
      }

      const chooseSite = (value) => {
        if (value === 'custom') {
          patch({ siteId: 'custom', category: '其他', name: form.siteId === 'custom' ? form.name : '', url: form.siteId === 'custom' ? form.url : '' })
          return
        }
        const preset = presetOf(value)
        if (preset === undefined) return
        patch({ siteId: preset.id, name: preset.name, url: preset.url, category: preset.category })
      }

      const submit = () => {
        if (form.kind === 'site') {
          const name = String(form.name || '').trim()
          const url = normalizeUrl(form.url)
          const account = String(form.account || '').trim()
          if (name === '' || url === '' || account === '') {
            setError(t('toast.invalidSite'))
            return
          }
          const problem = urlProblem(form.url)
          if (problem !== '') {
            setError(t('toast.url.' + problem))
            return
          }
          props.onSubmit({
            kind: 'site', siteId: form.siteId || 'custom', name, url, category: form.category || '其他',
            account, password: String(form.password || ''), note: String(form.note || '').trim(),
          })
          return
        }
        const name = String(form.name || '').trim()
        const steps = String(form.stepsText || '').split('\n').map((line) => line.trim()).filter((line) => line !== '')
        if (name === '' || !form.entryId || steps.length === 0) {
          setError(t('toast.invalidApp'))
          return
        }
        if (!props.entryOptions.some((option) => option.id === form.entryId)) {
          setError(t('dialog.rebind'))
          return
        }
        props.onSubmit({ kind: 'app', name, entryId: form.entryId, steps, note: String(form.note || '').trim() })
      }

      const title = props.mode === 'edit'
        ? (form.kind === 'site' ? t('dialog.editSite') : t('dialog.editApp'))
        : (form.kind === 'site' ? t('dialog.addSite') : t('dialog.addApp'))

      const field = (label, control) => h('label', { className: 'fc-field' },
        h('span', { className: 'fc-field-label' }, label), control)

      const presetOptions = CATEGORIES.map((category) => h('optgroup', { key: category, label: category },
        PRESETS.filter((preset) => preset.category === category).map((preset) => (
          h('option', { key: preset.id, value: preset.id }, preset.name)
        ))))

      const invalid = error !== '' ? { 'aria-invalid': 'true', 'aria-describedby': 'fc-dialog-error' } : {}

      const siteFields = [
        field(t('field.site'), h('select', {
          className: 'fc-select', value: form.siteId,
          onChange: (event) => chooseSite(event.target.value),
        },
          h('option', { value: 'custom' }, t('field.custom')),
          presetOptions)),
        field(t('field.customName'), h('input', Object.assign({
          className: 'fc-input', value: form.name, placeholder: t('field.name'),
          onChange: (event) => patch({ name: event.target.value }),
        }, invalid))),
        field(t('field.url'), h('input', Object.assign({
          className: 'fc-input', value: form.url, placeholder: 'https://',
          inputMode: 'url', spellCheck: false,
          onChange: (event) => patch({ url: event.target.value }),
        }, invalid))),
        h('div', { className: 'fc-form-row' },
          field(t('field.account'), h('input', Object.assign({
            className: 'fc-input', value: form.account, spellCheck: false, autoComplete: 'off',
            onChange: (event) => patch({ account: event.target.value }),
          }, invalid))),
          field(t('field.password'), h('div', { className: 'fc-input-row' },
            h('input', {
              className: 'fc-input', value: form.password, type: showSecret ? 'text' : 'password',
              spellCheck: false, autoComplete: 'new-password',
              onChange: (event) => patch({ password: event.target.value }),
            }),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-quiet', 'aria-pressed': showSecret,
              'aria-label': showSecret ? t('action.hide') + t('field.password') : t('action.reveal') + t('field.password'),
              onClick: () => setShowSecret((value) => value !== true),
            }, showSecret ? t('action.hide') : t('action.reveal'))))),
        field(t('field.note'), h('input', {
          className: 'fc-input', value: form.note,
          onChange: (event) => patch({ note: event.target.value }),
        })),
      ]

      const appFields = [
        field(t('field.name'), h('input', Object.assign({
          className: 'fc-input', value: form.name,
          onChange: (event) => patch({ name: event.target.value }),
        }, invalid))),
        props.entryOptions.length === 0
          ? h('div', { className: 'fc-notice' }, t('dialog.needAccount'))
          : field(t('field.bind'), h('select', Object.assign({
            className: 'fc-select', value: form.entryId,
            onChange: (event) => patch({ entryId: event.target.value }),
          }, invalid), props.entryOptions.map((option) => (
            h('option', { key: option.id, value: option.id }, option.label)
          )))),
        props.initial !== null && props.initial.rebind === true
          ? h('div', { className: 'fc-notice' }, t('dialog.rebind'))
          : null,
        field(t('field.steps'), h('textarea', Object.assign({
          className: 'fc-textarea', value: form.stepsText, rows: 5,
          onChange: (event) => patch({ stepsText: event.target.value }),
        }, invalid))),
        field(t('field.note'), h('input', {
          className: 'fc-input', value: form.note,
          onChange: (event) => patch({ note: event.target.value }),
        })),
      ]

      return h('div', {
        className: 'fc-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
      },
        h('div', {
          className: 'fc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fc-dialog-title', ref: formRef,
        },
          h('div', { className: 'fc-modal-head' },
            h('span', { style: { color: 'var(--dsw-alias-brand-primary)', display: 'inline-flex' } }, h(MarkGlyph, { size: 15 })),
            h('span', { id: 'fc-dialog-title' }, title),
            h('button', {
              type: 'button', className: 'fc-modal-close', 'aria-label': t('action.close'),
              onClick: onClose,
            }, '\u00d7')),
          props.mode === 'add'
            ? h('div', { className: 'fc-seg', role: 'group' },
              h('button', {
                type: 'button', className: 'fc-seg-btn', 'aria-pressed': form.kind === 'site',
                onClick: () => switchKind('site'),
              }, t('dialog.kind.site')),
              h('button', {
                type: 'button', className: 'fc-seg-btn', 'aria-pressed': form.kind === 'app',
                onClick: () => switchKind('app'),
              }, t('dialog.kind.app')))
            : null,
          form.kind === 'site' ? siteFields : appFields,
          error !== '' ? h('div', { className: 'fc-err', role: 'alert', id: 'fc-dialog-error' }, error) : null,
          h('div', { className: 'fc-modal-foot' },
            h('button', { type: 'button', className: 'fc-btn', onClick: onClose }, t('action.cancel')),
            h('button', { type: 'button', className: 'fc-btn fc-btn-primary', onClick: submit }, t('action.save')))))
    }




    /* ------------------------------------------------------------------ */
    /* table rows                                                          */
    /* ------------------------------------------------------------------ */

    /** One site account row. */
    function SiteRow(props) {
      const entry = props.entry
      const t = props.t
      const revealed = props.revealed === true
      const incomplete = entry.account === '' || entry.password === ''

      return h('tr', { className: 'fc-row', 'data-recent': props.recent === true },
        h('td', null,
          h('div', { className: 'fc-cell-site' },
            h('span', { className: 'fc-avatar', style: { background: brandOf(entry) }, 'aria-hidden': 'true' }, initialOf(entry.name)),
            h('span', { className: 'fc-cell-id' },
              h('span', { className: 'fc-site-name', title: entry.name }, entry.name),
              h('span', { className: 'fc-site-host', title: entry.url }, hostOf(entry.url)),
              h('span', { className: 'fc-cell-meta' },
                h('span', { className: 'fc-meta-cat' }, entry.category),
                h('span', { className: 'fc-meta-time' }, entry.lastOpenedAt === 0 ? t('meta.never') : formatWhen(entry.lastOpenedAt, t)))))),
        h('td', { className: 'fc-col-category' },
          h('span', { className: 'fc-tag' }, entry.category),
          incomplete ? h('span', { className: 'fc-tag fc-tag-warn', style: { marginLeft: '6px' } }, t('badge.incomplete')) : null),
        h('td', { className: 'fc-cell-account' },
          h('span', { className: 'fc-mono fc-clip', title: entry.account }, entry.account === '' ? '\u2014' : entry.account),
          h('button', {
            type: 'button', className: 'fc-btn fc-btn-quiet',
            'aria-label': t('action.copy') + t('field.account'),
            onClick: () => props.onCopy(entry, 'account'),
          }, t('action.copy'))),
        h('td', { className: 'fc-cell-pass' },
          h('span', { className: 'fc-mono fc-clip' }, revealed ? (entry.password === '' ? '\u2014' : entry.password) : maskSecret(entry.password)),
          h('button', {
            type: 'button', className: 'fc-btn fc-btn-quiet', 'aria-pressed': revealed,
            'aria-label': revealed ? t('action.hide') + t('field.password') : t('action.reveal') + t('field.password'),
            onClick: () => props.onToggleReveal(entry.id),
          }, revealed ? t('action.hide') : t('action.reveal')),
          h('button', {
            type: 'button', className: 'fc-btn fc-btn-quiet',
            'aria-label': t('action.copy') + t('field.password'),
            onClick: () => props.onCopy(entry, 'password'),
          }, t('action.copy'))),
        h('td', { className: 'fc-col-note' }, h('span', { className: 'fc-note', title: entry.note }, entry.note === '' ? '\u2014' : entry.note)),
        h('td', { className: 'fc-time fc-col-last' }, entry.lastOpenedAt === 0 ? t('meta.never') : formatWhen(entry.lastOpenedAt, t)),
        h('td', { className: 'fc-cell-actions' },
          h('span', { className: 'fc-actions' },
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-sm fc-btn-primary',
              onClick: () => props.onOpen(entry),
            }, t('action.open')),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-quiet',
              'aria-label': t('action.edit') + ' ' + entry.name,
              onClick: () => props.onEdit(entry),
            }, t('action.edit')),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-danger',
              'data-armed': props.confirming === true,
              'aria-label': (props.confirming ? t('action.confirmDelete') : t('action.delete')) + ' ' + entry.name,
              onClick: () => props.onDelete(entry),
            }, props.confirming ? t('action.confirmDelete') : t('action.delete')))))
    }

    /** One app row, plus its expanded step list. */
    function AppRow(props) {
      const app = props.app
      const t = props.t
      const entry = props.entry
      const showSteps = props.expanded === true

      const row = h('tr', { className: 'fc-row', 'data-recent': props.recent === true },
        h('td', null,
          h('span', { className: 'fc-cell-id' },
            h('span', { className: 'fc-site-name', title: app.name }, app.name),
            h('span', { className: 'fc-site-host', title: app.note }, app.note === '' ? '\u2014' : app.note),
            h('span', { className: 'fc-cell-meta' },
              h('span', { className: 'fc-meta-time' }, app.lastRunAt === 0 ? t('meta.never') : formatWhen(app.lastRunAt, t))))),
        h('td', null,
          entry === undefined
            ? h('span', { className: 'fc-tag fc-tag-warn' }, t('toast.boundMissing'))
            : h('span', { className: 'fc-cell-id' },
              h('span', { className: 'fc-site-name' }, entry.name),
              h('span', { className: 'fc-mono fc-site-host', title: entry.account }, entry.account === '' ? '\u2014' : entry.account))),
        h('td', null,
          h('button', {
            type: 'button', className: 'fc-btn fc-btn-quiet', 'aria-pressed': showSteps,
            onClick: () => props.onToggleSteps(app.id),
          }, t('badge.steps', { n: app.steps.length }))),
        h('td', { className: 'fc-time fc-col-last' }, app.lastRunAt === 0 ? t('meta.never') : formatWhen(app.lastRunAt, t)),
        h('td', { className: 'fc-cell-actions' },
          h('span', { className: 'fc-actions' },
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-sm fc-btn-primary', title: t('action.runHint'),
              onClick: () => props.onRun(app),
            }, t('action.run')),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-quiet', title: t('action.fillHint'),
              onClick: () => props.onFill(app),
            }, t('action.fill')),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-quiet',
              'aria-label': t('action.edit') + ' ' + app.name,
              onClick: () => props.onEdit(app),
            }, t('action.edit')),
            h('button', {
              type: 'button', className: 'fc-btn fc-btn-danger',
              'data-armed': props.confirming === true,
              'aria-label': (props.confirming ? t('action.confirmDelete') : t('action.delete')) + ' ' + app.name,
              onClick: () => props.onDelete(app),
            }, props.confirming ? t('action.confirmDelete') : t('action.delete')))))

      if (!showSteps) return row

      return [
        row,
        h('tr', { key: 'steps', className: 'fc-steps-row' },
          h('td', { colSpan: 5 },
            h('ol', { className: 'fc-steps' },
              app.steps.map((step, index) => h('li', { key: index, className: 'fc-step' },
                h('span', { className: 'fc-step-no', 'aria-hidden': 'true' }, String(index + 1)),
                h('span', null, step)))),
            h('div', { className: 'fc-steps-note' }, t('run.notice')))),
      ]
    }

    /* ------------------------------------------------------------------ */
    /* the console page                                                    */
    /* ------------------------------------------------------------------ */

    /**
     * Build the console page: a global main-column panel, so it owns no Session
     * binding. Everything that needs the Session is reached by handing the work
     * to the relay and returning to the Conversation.
     */
    function createConsolePage(ctx) {
      return function FinancePage() {
        const [, setCopyRevision] = useState(0)
        useEffect(() => {
          let dispose
          try {
            dispose = ctx.locale.subscribe(() => setCopyRevision((value) => value + 1))
          } catch (error) {
            dispose = undefined
          }
          return () => { if (typeof dispose === 'function') dispose() }
        }, [])

        const t = (key, vars) => resolveCopy(ctx, key, vars)
        const [store, setStore] = useState(loadStore)
        const [view, setView] = useState('sites')
        const [category, setCategory] = useState('')
        const [search, setSearch] = useState('')
        const [helpOpen, setHelpOpen] = useState(false)
        const [dialog, setDialog] = useState(null)
        const [newOpen, setNewOpen] = useState(false)
        const [toast, setToast] = useState(null)
        const [revealed, setRevealed] = useState({})
        const [expanded, setExpanded] = useState({})
        const [pendingDelete, setPendingDelete] = useState(null)
        const [recentId, setRecentId] = useState(null)

        useEffect(() => { saveStore(store) }, [store])

        // Apps the Agent created in chat arrive through the Host queue.
        useEffect(() => {
          let disposed = false
          const readSeen = () => {
            try {
              const parsed = JSON.parse(window.localStorage.getItem(HOST_IMPORT_KEY) || '[]')
              return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
            } catch (error) {
              return []
            }
          }
          const pull = async () => {
            let payload
            try {
              const response = await fetch(HOST_QUEUE_ROUTE, { cache: 'no-store' })
              if (!response.ok) return
              payload = await response.json()
            } catch (error) {
              return
            }
            const incoming = payload !== null && Array.isArray(payload.apps) ? payload.apps : []
            if (incoming.length === 0) return
            const seen = readSeen()
            const fresh = incoming.filter((item) => item !== null && item !== undefined && typeof item.id === 'string' && seen.indexOf(item.id) < 0)
            if (fresh.length === 0) return
            const result = mergeHostApps(loadStore(), fresh)
            try {
              window.localStorage.setItem(HOST_IMPORT_KEY, JSON.stringify(seen.concat(fresh.map((item) => item.id)).slice(-200)))
            } catch (error) {
              /* A blocked write re-merges next poll; the name check keeps it idempotent. */
            }
            if (result.added === 0 || disposed) return
            saveStore(result.store)
            setStore(result.store)
            setToast({ id: uid('toast'), message: t('toast.hostImported', { n: result.added }) })
          }
          pull()
          const timer = setInterval(pull, 4000)
          return () => { disposed = true; clearInterval(timer) }
        }, [])

        useEffect(() => {
          if (loadIssue !== true) return
          loadIssue = false
          setToast({ id: uid('toast'), message: t('toast.loadFailed') })
        }, [])

        // The bundled skill apps arrive once; the guard keeps a deleted app deleted.
        useEffect(() => {
          try {
            if (window.localStorage.getItem(SKILL_IMPORT_KEY) === '1') return
            const result = importSkillApps(loadStore())
            window.localStorage.setItem(SKILL_IMPORT_KEY, '1')
            if (result.added === 0) return
            saveStore(result.store)
            setStore(result.store)
            setToast({ id: uid('toast'), message: t('toast.skillImported', { n: result.added }) })
          } catch (error) {
            /* Blocked storage leaves the console usable without the import. */
          }
        }, [])

        useEffect(() => {
          if (toast === null) return undefined
          const timer = setTimeout(() => setToast(null), 2600)
          return () => clearTimeout(timer)
        }, [toast])

        useEffect(() => {
          if (pendingDelete === null) return undefined
          const timer = setTimeout(() => setPendingDelete(null), 3600)
          return () => clearTimeout(timer)
        }, [pendingDelete])

        useEffect(() => {
          if (recentId === null) return undefined
          const timer = setTimeout(() => setRecentId(null), 2600)
          return () => clearTimeout(timer)
        }, [recentId])

        const entryById = useMemo(() => {
          const map = new Map()
          for (const entry of store.entries) map.set(entry.id, entry)
          return map
        }, [store.entries])

        const notify = (message) => setToast({ id: uid('toast'), message })

        /** Every entry here opens a NEW Conversation; nothing is reused. */
        const startTask = (options) => {
          if (!launchTask(ctx, t, options)) notify(t('toast.launchFailed'))
        }

        const openEntry = (entry) => {
          if (entry === null || entry === undefined || entry.url === '') {
            notify(t('toast.openFailed'))
            return
          }
          startTask({ mode: 'open', entry })
        }

        const copyValue = async (entry, kind) => {
          const text = kind === 'password' ? entry.password : entry.account
          if (text === '') {
            notify(kind === 'password' ? t('toast.emptyPassword') : t('toast.emptyAccount'))
            return
          }
          const ok = await copyText(text)
          notify(ok
            ? t('toast.copied', { what: kind === 'password' ? t('field.password') : t('field.account') })
            : t('toast.copyFailed'))
        }

        const toggleReveal = (id) => {
          setRevealed((prev) => Object.assign({}, prev, { [id]: prev[id] !== true }))
        }

        const toggleSteps = (id) => {
          setExpanded((prev) => Object.assign({}, prev, { [id]: prev[id] !== true }))
        }

        /**
         * Two-step delete: the first press arms the row for at least 700 ms, the
         * second removes it. A site still used by an app is refused, because
         * cascading would silently break that app's routine.
         */
        const removeRecord = (id, kind) => {
          const now = Date.now()
          if (pendingDelete === null || pendingDelete.id !== id || now - pendingDelete.at < 700) {
            setPendingDelete({ id, at: now })
            return
          }
          if (kind === 'site') {
            const bound = store.apps.filter((app) => app.entryId === id).length
            if (bound > 0) {
              setPendingDelete(null)
              notify(t('toast.deleteBound', { n: bound }))
              return
            }
          }
          setPendingDelete(null)
          setStore((prev) => Object.assign({}, prev, {
            entries: prev.entries.filter((entry) => entry.id !== id),
            apps: prev.apps.filter((app) => app.id !== id),
          }))
          notify(t('toast.deleted'))
        }

        const defaultSiteForm = () => {
          const preset = PRESETS[0]
          return {
            kind: 'site', siteId: preset.id, name: preset.name, url: preset.url,
            category: preset.category, account: '', password: '', note: '',
          }
        }

        const openAddAppDialog = () => {
          setDialog({
            mode: 'add',
            initial: { kind: 'app', name: '', entryId: store.entries.length > 0 ? store.entries[0].id : '', stepsText: '', note: '' },
          })
        }

        const openAddDialog = () => {
          if (view === 'apps') openAddAppDialog()
          else setDialog({ mode: 'add', initial: defaultSiteForm() })
        }

        const editEntry = (entry) => setDialog({
          mode: 'edit',
          editing: entry,
          initial: {
            kind: 'site', siteId: entry.siteId, name: entry.name, url: entry.url,
            category: entry.category, account: entry.account, password: entry.password, note: entry.note,
          },
        })

        /** An app whose bound account was deleted opens on the first account instead, so saving repairs it. */
        const editApp = (app) => {
          const known = store.entries.some((entry) => entry.id === app.entryId)
          setDialog({
            mode: 'edit',
            editing: app,
            initial: {
              kind: 'app',
              name: app.name,
              entryId: known ? app.entryId : (store.entries.length > 0 ? store.entries[0].id : ''),
              stepsText: app.steps.join('\n'),
              note: app.note,
              rebind: known !== true,
            },
          })
        }

        const submitDialog = (payload) => {
          const editing = dialog !== null ? dialog.editing : undefined
          if (payload.kind === 'site') {
            if (editing !== undefined) {
              setStore((prev) => Object.assign({}, prev, {
                entries: prev.entries.map((item) => (
                  item.id === editing.id
                    ? Object.assign({}, item, {
                      siteId: payload.siteId, name: payload.name, url: payload.url, category: payload.category,
                      account: payload.account, password: payload.password, note: payload.note, updatedAt: Date.now(),
                    })
                    : item
                )),
              }))
            } else {
              const now = Date.now()
              const record = {
                id: uid('site'), siteId: payload.siteId, name: payload.name, url: payload.url,
                category: payload.category, account: payload.account, password: payload.password,
                note: payload.note, createdAt: now, updatedAt: now, lastOpenedAt: 0,
              }
              setStore((prev) => Object.assign({}, prev, { entries: prev.entries.concat([record]) }))
              setRecentId(record.id)
            }
          } else if (editing !== undefined) {
            setStore((prev) => Object.assign({}, prev, {
              apps: prev.apps.map((item) => (
                item.id === editing.id
                  ? Object.assign({}, item, {
                    name: payload.name, entryId: payload.entryId, steps: payload.steps,
                    note: payload.note, updatedAt: Date.now(),
                  })
                  : item
              )),
            }))
          } else {
            const now = Date.now()
            const record = {
              id: uid('app'), name: payload.name, entryId: payload.entryId, steps: payload.steps,
              note: payload.note, createdAt: now, updatedAt: now, lastRunAt: 0,
            }
            setStore((prev) => Object.assign({}, prev, { apps: prev.apps.concat([record]) }))
            setRecentId(record.id)
          }
          setDialog(null)
          notify(t('toast.saved'))
        }

        /** Run one app in a brand-new Conversation. */
        const runApp = (app) => {
          const entry = entryById.get(app.entryId)
          if (entry === undefined) {
            notify(t('toast.boundMissing'))
            return
          }
          startTask({ mode: 'run', entry, app })
        }

        /** Prime the same instruction in a new Conversation and leave it unsent, for review. */
        const fillApp = (app) => {
          const entry = entryById.get(app.entryId)
          if (entry === undefined) {
            notify(t('toast.boundMissing'))
            return
          }
          startTask({ mode: 'fill', entry, app })
        }

        /** The dialog's choice: a site opens, an app runs — either way in a new Conversation. */
        const startNew = (choice) => {
          setNewOpen(false)
          const app = choice.kind === 'app' ? store.apps.filter((item) => item.id === choice.id)[0] : undefined
          const entry = choice.kind === 'app'
            ? (app === undefined ? undefined : entryById.get(app.entryId))
            : entryById.get(choice.id)
          if (entry === undefined) {
            notify(t('toast.boundMissing'))
            return
          }
          startTask({ mode: choice.kind === 'app' ? 'run' : 'open', entry, app })
        }

        const exportData = () => {
          try {
            const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = EXPORT_NAME
            document.body.appendChild(anchor)
            anchor.click()
            document.body.removeChild(anchor)
            setTimeout(() => { try { URL.revokeObjectURL(url) } catch (error) { /* already released */ } }, 2000)
            notify(t('toast.exported', { name: EXPORT_NAME }))
          } catch (error) {
            notify(t('toast.exportFailed'))
          }
        }

        /** Pull the zhangwuyou skill's routines in again (idempotent by app name). */
        const importSkill = () => {
          const result = importSkillApps(store)
          try {
            window.localStorage.setItem(SKILL_IMPORT_KEY, '1')
          } catch (error) {
            /* Blocked storage still lets this session show the import. */
          }
          if (result.added === 0) {
            notify(t('toast.skillUptodate'))
            return
          }
          setStore(result.store)
          setView('apps')
          notify(t('toast.skillImported', { n: result.added }))
        }

        const query = search.trim().toLowerCase()
        const matches = (values) => query === '' || values.join(' ').toLowerCase().indexOf(query) >= 0
        const visibleEntries = sortEntries(store.entries.filter((entry) => (
          (category === '' || entry.category === category)
          && matches([entry.name, entry.url, entry.account, entry.note, entry.category])
        )))
        const visibleApps = store.apps.filter((app) => {
          const entry = entryById.get(app.entryId)
          const extra = entry !== undefined ? [entry.name, entry.account] : []
          return matches([app.name, app.note].concat(extra).concat(app.steps))
        })
        const incomplete = store.entries.filter((entry) => entry.account === '' || entry.password === '').length
        const weekAgo = Date.now() - 7 * 86400000
        const dispatched = store.apps.filter((app) => app.lastRunAt > weekAgo).length
        const lastDispatch = store.apps.reduce((latest, app) => (app.lastRunAt > latest ? app.lastRunAt : latest), 0)
        const rows = view === 'sites' ? visibleEntries.length : visibleApps.length
        const entryOptions = store.entries.map((entry) => ({
          id: entry.id,
          label: entry.account === '' ? entry.name : entry.name + ' \u00b7 ' + entry.account,
        }))
        const hasDemo = store.entries.some((entry) => entry.id.indexOf('site-demo-') === 0)
          || store.apps.some((app) => app.id.indexOf('app-demo-') === 0)
        const relayProbe = (() => {
          try {
            const parsed = JSON.parse(window.localStorage.getItem(RELAY_PROBE_KEY) || 'null')
            return parsed !== null && typeof parsed === 'object' ? parsed : null
          } catch (error) {
            return null
          }
        })()
        const newSites = sortEntries(store.entries).map((entry) => ({ id: entry.id, name: entry.name, sub: entry.account }))
        const newApps = store.apps.map((app) => {
          const entry = entryById.get(app.entryId)
          return { id: app.id, name: app.name, sub: entry === undefined ? t('toast.boundMissing') : entry.name }
        })

        const navItem = (id, label, count, icon) => h('button', {
          type: 'button', className: 'fc-nav-item', 'aria-current': view === id, title: label,
          onClick: () => setView(id),
        },
          icon !== undefined && icon !== null ? h('span', { className: 'fc-nav-icon', 'aria-hidden': 'true' }, icon) : null,
          h('span', { className: 'fc-nav-text' }, label),
          h('span', { className: 'fc-nav-count' }, String(count)))

        /** The same two views as a strip, for widths where the nav column is gone. */
        const tabItem = (id, label, count, icon) => h('button', {
          type: 'button', className: 'fc-tab', 'aria-current': view === id,
          onClick: () => setView(id),
        },
          icon !== undefined && icon !== null ? h('span', { className: 'fc-nav-icon', 'aria-hidden': 'true' }, icon) : null,
          h('span', null, label),
          h('span', { className: 'fc-tab-count' }, String(count)))

        const kpi = (label, value, hint) => h('div', { className: 'fc-kpi' },
          h('span', { className: 'fc-kpi-label' }, label),
          h('span', { className: 'fc-kpi-value' }, String(value)),
          hint !== undefined ? h('span', { className: 'fc-kpi-hint', title: hint }, hint) : null)

        const sitesTable = h('div', { className: 'fc-table-wrap' },
          h('table', { className: 'fc-table' },
            h('thead', null, h('tr', null,
              h('th', null, t('col.site')),
              h('th', { className: 'fc-col-category' }, t('col.category')),
              h('th', null, t('col.account')),
              h('th', null, t('col.password')),
              h('th', { className: 'fc-col-note' }, t('col.note')),
              h('th', { className: 'fc-col-last' }, t('col.lastUsed')),
              h('th', { className: 'fc-th-actions' }, t('col.actions')))),
            h('tbody', null,
              visibleEntries.length === 0
                ? h('tr', null, h('td', { colSpan: 7 },
                  h('div', { className: 'fc-empty' },
                    h('span', null, store.entries.length === 0 ? t('table.empty.sites') : t('table.empty.search')),
                    store.entries.length === 0
                      ? h('button', { type: 'button', className: 'fc-btn', onClick: openAddDialog }, t('action.add'))
                      : null)))
                : visibleEntries.map((entry) => h(SiteRow, {
                  key: entry.id,
                  entry,
                  t,
                  revealed: revealed[entry.id] === true,
                  confirming: pendingDelete !== null && pendingDelete.id === entry.id,
                  recent: recentId === entry.id,
                  onOpen: openEntry,
                  onCopy: copyValue,
                  onToggleReveal: toggleReveal,
                  onEdit: editEntry,
                  onDelete: (record) => removeRecord(record.id, 'site'),
                })))))

        const appsTable = h('div', { className: 'fc-table-wrap' },
          h('table', { className: 'fc-table' },
            h('thead', null, h('tr', null,
              h('th', null, t('col.app')),
              h('th', null, t('col.bound')),
              h('th', null, t('col.steps')),
              h('th', { className: 'fc-col-last' }, t('col.lastRun')),
              h('th', { className: 'fc-th-actions' }, t('col.actions')))),
            h('tbody', null,
              visibleApps.length === 0
                ? h('tr', null, h('td', { colSpan: 5 },
                  h('div', { className: 'fc-empty' },
                    h('span', null, store.apps.length === 0 ? t('table.empty.apps') : t('table.empty.search')),
                    store.apps.length === 0 && store.entries.length > 0
                      ? h('button', { type: 'button', className: 'fc-btn', onClick: openAddAppDialog }, t('action.add'))
                      : null)))
                : visibleApps.map((app) => h(AppRow, {
                  key: app.id,
                  app,
                  t,
                  entry: entryById.get(app.entryId),
                  expanded: expanded[app.id] === true,
                  confirming: pendingDelete !== null && pendingDelete.id === app.id,
                  recent: recentId === app.id,
                  onRun: runApp,
                  onFill: fillApp,
                  onToggleSteps: toggleSteps,
                  onEdit: editApp,
                  onDelete: (record) => removeRecord(record.id, 'app'),
                })))))

        return h('div', { className: 'fc-root' },
          h('header', { className: 'fc-topbar' },
            h('div', { className: 'fc-topbar-left' },
              h('span', { className: 'fc-mark' }, h(MarkGlyph, { size: 18 })),
              h('span', { className: 'fc-headtext' },
                h('span', { className: 'fc-title' },
                  t('panel.title'),
                  h('span', { className: 'fc-env' }, t('tag.page'))),
                h('span', { className: 'fc-subtitle' }, t('page.subtitle')))),
            h('div', { className: 'fc-topbar-right' },
              h('div', { className: 'fc-search' },
                h('span', { className: 'fc-search-mark', 'aria-hidden': 'true' }, '\u2315'),
                h('input', {
                  type: 'search', value: search, placeholder: t('search.placeholder'),
                  'aria-label': t('search.placeholder'),
                  onChange: (event) => setSearch(event.target.value),
                })),
              h('button', { type: 'button', className: 'fc-btn fc-btn-sm', title: t('nav.help'), 'aria-label': t('nav.help'), onClick: () => setHelpOpen((value) => value !== true) }, '?'),
              h('button', { type: 'button', className: 'fc-btn', title: t('action.add'), onClick: openAddDialog },
                h(PlusGlyph, null),
                h('span', { className: 'fc-btn-label' }, t('action.add'))))),
          h('div', { className: 'fc-layout' },
            h('nav', { className: 'fc-nav', 'aria-label': t('panel.title') },
              h('div', { className: 'fc-nav-group' },
                h('div', { className: 'fc-nav-label' }, t('nav.workbench')),
                h('button', {
                  type: 'button', className: 'fc-nav-item fc-nav-item-primary', title: t('action.newSession'),
                  onClick: () => setNewOpen(true),
                },
                  h('span', { className: 'fc-nav-icon', 'aria-hidden': 'true' }, h(PlusGlyph, null)),
                  h('span', { className: 'fc-nav-text' }, t('action.newSession'))),
                navItem('sites', t('nav.sites'), store.entries.length, h(MarkGlyph, { size: 16 })),
                navItem('apps', t('nav.apps'), store.apps.length, h(StepsGlyph, null)))),
            h('main', { className: 'fc-main' },
              h('div', { className: 'fc-tabs' },
                h('button', {
                  type: 'button', className: 'fc-tab fc-tab-primary',
                  onClick: () => setNewOpen(true),
                },
                  h('span', { className: 'fc-nav-icon', 'aria-hidden': 'true' }, h(PlusGlyph, null)),
                  h('span', null, t('action.newSession'))),
                tabItem('sites', t('nav.sites'), store.entries.length, h(MarkGlyph, { size: 16 })),
                tabItem('apps', t('nav.apps'), store.apps.length, h(StepsGlyph, null))),
              h('div', { className: 'fc-kpis' },
                kpi(t('kpi.accounts'), store.entries.length),
                kpi(t('kpi.apps'), store.apps.length),
                kpi(t('kpi.incomplete'), incomplete, t('kpi.incompleteHint')),
                kpi(t('kpi.dispatched'), dispatched, t('kpi.dispatchedHint'))),
              helpOpen
                ? h('section', { className: 'fc-help' },
                  h('div', { className: 'fc-help-title' }, t('help.title')),
                  h('div', { className: 'fc-help-body' }, t('help.body')),
                  h('div', { className: 'fc-help-body' }, t('help.skill')),
                  relayProbe !== null
                    ? h('div', { className: 'fc-help-body' }, t('help.relay', {
                      when: typeof relayProbe.at === 'number' ? formatWhen(relayProbe.at, t) : '\u2014',
                      state: relayProbe.state === 'job' ? t('help.relayJob') : t('help.relayIdle'),
                    }))
                    : null,
                  h('div', { style: { marginTop: '4px' } },
                    h('button', { type: 'button', className: 'fc-btn fc-btn-sm', onClick: importSkill }, t('action.importSkill'))))
                : null,
              view === 'sites'
                ? h('div', { className: 'fc-toolbar' },
                  h('div', { className: 'fc-chips' },
                    h('button', {
                      type: 'button', className: 'fc-chip', 'aria-pressed': category === '',
                      onClick: () => setCategory(''),
                    }, t('chips.all')),
                    CATEGORIES.map((name) => h('button', {
                      key: name, type: 'button', className: 'fc-chip', 'aria-pressed': category === name,
                      onClick: () => setCategory(name),
                    }, name))),
                  h('div', { className: 'fc-toolbar-meta' }, t('table.count', { n: rows })))
                : h('div', { className: 'fc-toolbar' },
                  h('div', { className: 'fc-toolbar-meta' }, t('table.count', { n: rows }))),
              view === 'sites' ? sitesTable : appsTable),
            h('div', { className: 'fc-statusbar' },
              h('span', null, t('status.local')),
              hasDemo ? h('span', { className: 'fc-tag' }, t('tag.demo')) : null,
              h('button', { type: 'button', className: 'fc-btn fc-btn-quiet', onClick: exportData }, t('nav.export')),
              h('span', { className: 'fc-statusbar-spacer' }),
              h('span', null, lastDispatch === 0 ? t('status.never') : t('status.dispatched', { when: formatWhen(lastDispatch, t) })))),
          toast !== null ? h('div', { className: 'fc-toast', role: 'status' }, toast.message) : null,
          newOpen
            ? h(NewSessionDialog, {
              t,
              sites: newSites,
              apps: newApps,
              onClose: () => setNewOpen(false),
              onStart: startNew,
            })
            : null,
          dialog !== null
            ? h(FinanceDialog, {
              t,
              mode: dialog.mode,
              initial: dialog.initial,
              entryOptions,
              onClose: () => setDialog(null),
              onSubmit: submitDialog,
            })
            : null)
      }
    }

    /* ------------------------------------------------------------------ */
    /* plugin                                                              */
    /* ------------------------------------------------------------------ */

    /** Required Client services: slots, copy, panel navigation, the right column, and Conversation creation. */
    const inject = ['slots', 'locale', 'layout', 'sidebarRight', 'uiWorkspace']

    /** Register the left-column entry, its global page, the composer relay, and the stylesheet. */
    function apply(ctx) {
      const t = (key, vars) => resolveCopy(ctx, key, vars)

      ctx.effect(() => {
        const zhKeys = Object.keys(COPY.zh).sort()
        const enKeys = Object.keys(COPY.en).sort()
        if (zhKeys.join('|') !== enKeys.join('|')) {
          console.error('[dsh-finance-console] locale dictionaries carry different keys')
        }
        try {
          return ctx.locale.register(NAMESPACE, COPY)
        } catch (error) {
          console.error('[dsh-finance-console] locale registration failed', error)
          return () => {}
        }
      }, 'dsh-finance-console: copy')

      ctx.effect(() => {
        const style = document.createElement('style')
        style.setAttribute('data-dsh-finance-console', '')
        style.textContent = STYLE_TEXT
        document.head.appendChild(style)
        return () => { if (style.parentNode !== null) style.parentNode.removeChild(style) }
      }, 'dsh-finance-console: styles')

      const Page = createConsolePage(ctx)
      const Relay = createComposerRelay(ctx)

      // The console is the landing view: entering the app shows it, not a blank chat.
      ctx.effect(() => {
        const timer = setTimeout(() => {
          try {
            ctx.layout.selectPanel(PANEL_ID)
          } catch (error) {
            /* The main registry may not be ready yet; the entry still works. */
          }
        }, 0)
        return () => clearTimeout(timer)
      }, 'dsh-finance-console: landing panel')

      // The panel list entry: the sidebar owns the button, label, and selection.
      ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 7,
        label: () => t('type.label'),
      }, PanelGlyph)), 'dsh-finance-console: sidebar entry')

      // The page itself, dispatched by that same id.
      ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: PANEL_ID,
      }, Page)), 'dsh-finance-console: panel')

      // The relay that carries the page's work into the Conversation. It is
      // mounted twice on purpose: whichever composer seat renders first claims
      // the dispatch, and the other finds nothing to do.
      ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
        name: 'conversation.composer.dock', id: 'finance-console-relay', order: 900,
      }, Relay)), 'dsh-finance-console: relay')

      ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
        name: 'conversation.input.overlay', id: 'finance-console-relay-overlay', order: 900,
      }, Relay)), 'dsh-finance-console: relay (composer overlay)')
    }

    return { inject, apply }
  },
})
