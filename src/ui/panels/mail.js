// 水浒好汉传 — 邮件面板
import { getMails, getUnreadCount, formatMailTime, getAttachIcon, claimMail, claimAllMails, markRead } from "../../systems/mail.js";
import { addRewards } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

export function renderMail(state) {
  const mails = getMails();

  if (!mails.length) {
    return `<section class="panel"><div class="panel-heading"><h2>✉️ 邮件</h2></div>
      <div class="mail-empty">
        <div class="mail-empty-icon">📭</div>
        <p>暂无新邮件</p>
        <p class="mail-empty-hint">成就、签到等奖励会通过邮件发放</p>
      </div></section>`;
  }

  const unreadCount = mails.filter(m => m.status === "unread").length;

  let mailListHtml = "";
  for (const mail of mails) {
    const time = formatMailTime(mail.createdAt);
    const isReward = mail.type === "reward";
    const statusLabel = mail.status === "claimed" ? "已领取" : mail.status === "read" ? "已读" : "";
    const unreadDot = mail.status === "unread" ? '<span class="mail-dot"></span>' : "";

    let attachmentHtml = "";
    if (isReward && mail.attachments && mail.attachments.length) {
      attachmentHtml = `<div class="mail-attachments">
        ${mail.attachments.map(a => `<span class="mail-attach-tag">${getAttachIcon(a.type)} ${a.name} x${a.amount}</span>`).join("")}
      </div>`;
    }

    const claimBtn = (mail.status !== "claimed" && isReward && mail.attachments.length)
      ? `<button class="mail-claim-btn" data-action="claim-mail" data-mail-id="${mail.id}">📥 领取</button>`
      : (mail.status === "claimed" ? '<span class="mail-claimed-badge">✓ 已领取</span>' : "");

    const typeBadge = isReward
      ? '<span class="mail-type-badge mail-type-reward">🎁 奖励</span>'
      : '<span class="mail-type-badge mail-type-notice">📢 通知</span>';

    mailListHtml += `<article class="mail-card" data-mail-id="${mail.id}">
      <div class="mail-card-header" data-action="toggle-mail" data-mail-id="${mail.id}">
        ${unreadDot}
        <div class="mail-card-info">
          <div class="mail-card-title">${typeBadge}<span>${mail.title}</span></div>
          <span class="mail-card-time">${time}</span>
        </div>
        <span class="mail-toggle-icon">▶</span>
      </div>
      <div class="mail-card-body" data-mail-body="${mail.id}" style="display:none">
        <p class="mail-content">${mail.content}</p>
        ${attachmentHtml}
        ${claimBtn}
      </div>
    </article>`;
  }

  return `<section class="panel">
    <div class="panel-heading">
      <h2>✉️ 邮件${unreadCount ? ` <span class="mail-unread-badge">${unreadCount}</span>` : ''}</h2>
      <button class="text-button mail-claim-all" data-action="claim-all-mail">📥 一键领取</button>
    </div>
    <div class="mail-list">${mailListHtml}</div>
  </section>`;
}

// 处理点击展开/折叠
export function handleToggleMail(app, mailId) {
  const body = app.root.querySelector(`[data-mail-body="${mailId}"]`);
  if (!body) return;
  const header = body.previousElementSibling;
  const icon = header ? header.querySelector(".mail-toggle-icon") : null;
  const isVisible = body.style.display !== "none";

  if (isVisible) {
    body.style.display = "none";
    if (icon) icon.textContent = "▶";
  } else {
    body.style.display = "block";
    if (icon) icon.textContent = "▼";
    markRead(mailId);
    // 更新红点显示
    const dot = header.querySelector(".mail-dot");
    if (dot) dot.remove();
  }
  app.render();
}

// 处理领取单封邮件
export function handleClaimMail(app, mailId) {
  const result = claimMail(mailId);
  if (!result) return;

  // 如果有附件奖励，合并到资源
  if (result.attachments && result.attachments.length) {
    const rewardMap = {};
    for (const att of result.attachments) {
      rewardMap[att.type] = (rewardMap[att.type] || 0) + att.amount;
    }
    app.setState(addRewards(app.state, rewardMap));
    saveToLocal(app.state);

    const rewardText = result.attachments.map(a => `${a.name} x${a.amount}`).join("、");
    app.addBattleLog(`📧 领取邮件附件：${rewardText}`);
  }

  app.render();
}

// 处理一键领取
export function handleClaimAllMail(app) {
  const result = claimAllMails();
  if (!result || result.claimedCount === 0) {
    app.addBattleLog("没有可领取的邮件。");
    app.render();
    return;
  }

  if (result.attachments && result.attachments.length) {
    const rewardMap = {};
    for (const att of result.attachments) {
      rewardMap[att.type] = (rewardMap[att.type] || 0) + att.amount;
    }
    app.setState(addRewards(app.state, rewardMap));
    saveToLocal(app.state);

    const rewardText = result.attachments.map(a => `${a.name} x${a.amount}`).join("、");
    app.addBattleLog(`📧 一键领取 ${result.claimedCount} 封邮件：${rewardText}`);
  }

  app.render();
}
