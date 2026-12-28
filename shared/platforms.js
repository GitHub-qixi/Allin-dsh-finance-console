export const PLATFORMS = [
  ['kdzwy', '金蝶账无忧', 'gj.kdzwy.com/index_new.html', '代账软件', '账套与凭证', 'books'],
  ['etax', '自然人电子税务局', 'etax.chinatax.gov.cn', '电子税务', '个税与扣缴', 'tax'],
  ['inv-veri', '发票查验平台', 'inv-veri.chinatax.gov.cn', '发票与签章', '增值税发票查验', 'invoice'],
  ['gsxt', '企业信用公示系统', 'www.gsxt.gov.cn/index.html', '工商与信用', '登记与工商年报', 'company'],
  ['si', '社保公共服务平台', 'si.12333.gov.cn', '社保公积金', '社保权益查询', 'people'],
  ['fgk', '税收政策法规库', 'fgk.chinatax.gov.cn', '电子税务', '政策及有效性', 'law'],
  ['chinatax', '国家税务总局', 'www.chinatax.gov.cn', '电子税务', '各地税务局入口', 'tax'],
  ['jdy', '金蝶精斗云', 'www.jdy.com/login.html', '代账软件', '云会计', 'books'],
  ['hkj', '畅捷通好会计', 'hkj.chanjet.com', '代账软件', '智能记账', 'books'],
  ['ydz', '用友易代账', 'ydz.chanjet.com', '代账软件', '代账服务', 'books'],
  ['credit', '信用中国', 'www.creditchina.gov.cn', '工商与信用', '公共信用信息', 'company'],
  ['mof', '财政部', 'www.mof.gov.cn', '电子税务', '会计准则与公告', 'law'],
  ['icbc', '工商银行企业网银', 'corporbank.icbc.com.cn', '银行网银', '企业账户', 'bank'],
  ['ccb', '建设银行企业网银', 'login.ccb.com/cn/ebank/homepage_corporate.html', '银行网银', '企业电子银行', 'bank'],
  ['cmb', '招商银行企业网银', 'www.cmbchina.com/corporate/', '银行网银', '公司业务 · 网上企业银行', 'bank'],
  ['boc', '中国银行企业网银', 'www.boc.cn/ebanking/bocnet_cb/', '银行网银', '企业网络金融 · iGTB', 'bank'],
  ['abc', '农业银行企业网银', 'www.abchina.com/cn/wydl/CCustomerLogin_new/default.htm', '银行网银', '企业网银登录', 'bank'],
  ['chinaport', '中国电子口岸', 'www.chinaport.gov.cn', '发票与签章', '通关与外贸', 'invoice'],
  ['bestsign', '上上签电子签章', 'www.bestsign.cn', '发票与签章', '合同与签章', 'invoice'],
].map(([siteId, name, path, category, note, icon], i) => ({
  id: 'site-' + siteId, siteId, name, url: new URL('https://' + path).href, category, note, icon, favorite: i < 6,
}))

export const CATEGORIES = [...new Set(PLATFORMS.map(s => s.category)), '其他']
export const APP_TEMPLATES = [
  ['发票真伪与票面核对', 'inv-veri', '查验发票', ['核对待查发票的种类和必要字段。', '按页面要求填写查验条件，由我本人完成验证码。', '对照票面信息及查验结果，列出差异，无法查验时说明原因。']],
  ['政策适用性查询', 'fgk', '核对政策原文及有效期', ['先明确地区、纳税人类型、税种和所属期。', '查找主管部门发布的政策原文、修订与废止条款。', '列出文号、适用范围、生效日期、原文链接和待核实项。']],
  ['企业登记与年报查询', 'gsxt', '核实工商公示信息', ['按我提供的企业全称检索，确认唯一匹配。', '核对登记状态、最近公示年度与经营异常信息。', '按来源和查询日期整理，不更改任何登记信息。']],
  ['月度结账检查', 'kdzwy', '只读核对账套', ['核对账套、会计期间和记账进度。', '比对凭证、银行余额、往来和科目余额表。', '汇总不平项和缺少的回单，生成结账前检查清单，不结转或结账。']],
  ['银行流水与回单核对', 'icbc', '对照收支和回单', ['确认企业账户、起止日期，由本人登录网银。', '查询期间内收支与电子回单，按日期、金额和对方户名匹配。', '列出未匹配明细与合计，不发起转账或付款。']],
  ['增值税申报准备', 'chinatax', '检查资料与申报条件', ['确认企业所在地，通过税务机关官网进入对应地区的电子税务局。', '由我完成登录，核对企业和所属期。', '整理申报表、进销项与未完成事项，不提交申报或发起扣款。']],
].map(([name, siteId, note, steps]) => ({ id: 'template-' + siteId, name, siteId, note, steps,
  readOnly: true, skill: siteId === 'kdzwy' ? 'zhangwuyou' : '' }))

export const QUERIES = [
  ['企业信用核查', ['gsxt', 'credit'], '核对企业登记状态、最近年报及信用异常，标注来源、查询日期和差异。'],
  ['政策检索', ['fgk', 'mof'], '查找适用政策的原始文件、有效期、适用条件和后续修订，附原文链接。'],
  ['票账核对', ['inv-veri', 'kdzwy'], '对照发票查验结果和账套记录，按号码、日期、金额梳理差异与缺失项。'],
  ['月度对账', ['kdzwy', 'icbc'], '对照指定月份的账簿、银行流水和回单，列出未匹配项目及金额。'],
]
