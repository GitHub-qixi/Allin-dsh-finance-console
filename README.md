# DSH 财税工作台

在 DeepSeek Harness 里跨平台核对票账，按客户跟进收票、续约和回款。可以先预览助手会收到的完整指令，再决定是否发送。

**[下载安装包](https://github.com/GitHub-qixi/Allin-dsh-finance-console/releases/tag/v0.6.0)** · [Windows](docs/usage.md#windows-desktop) · [Web](docs/usage.md#web) · [操作手册](docs/usage.md) · [账号、邮件和频道配置](docs/配置与安装.md)

<picture>
  <source media="(max-width: 519px)" srcset="./docs/home-phone.png">
  <img src="./docs/home.png" width="100%" alt="财税工作台。首页可选择票账核对、常用平台和客户跟进日期。">
</picture>

## 0.6.0 新功能

- 同一平台可保存多个账号。初始为空，用户主动添加后加密保存在本机。可以按平台关闭提示，登录时从会话旁的钥匙入口手动取用。
- 在客户档案中预览并发送单封邮件。催单和续约可以分别通知客户、负责人，或逾期后转交。邮件需要配置 SMTP，频道推送需要[匹配的 IM 助理适配包](docs/配置与安装.md#通过-dsh-频道提醒)。
- 初次使用时，操作提示会随进度更新。点首页收件单可登记本月资料，按缺件跟进。

## 第一次核对票账

1. 在 DSH 中选择工作区，打开「财税工作台」，点「票账核对」。
2. 保持「只读查询」，核对平台、客户和所属期，展开「预览给助手的指令」。预览不会打开网站。
3. 点「填入对话」会新建会话、打开所选网站并保留草稿。点「发送给助手」才会请求模型执行任务。请在原站完成登录和扫码。

要跟进缺件，先在周历选到期日，再点「添加客户并跟进」。通知对象可以先选「仅工作台」。

[添加技能](docs/usage.md#放入技能即加载) · [催单和续约](docs/usage.md#每日催单和续约) · [数据与升级](docs/usage.md#本地数据与升级) · [开发与验证](docs/usage.md#开发与验证) · [第三方许可](THIRD-PARTY-NOTICES.txt)
