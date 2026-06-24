import { getMails, formatMailTime, getAttachIcon, claimMail, claimAllMails, markRead } from "../../systems/mail.js";
import { addRewards } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

function renderMailNotice(app) {
  const notice = app?._mailNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin:0 0 10px;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app?._mailRetry ? `<button class="text-button" type="button" data-action="mail-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="mail" style="padding:6px 12px">留在邮件页</button>
    </div>
  </div>`;
}

export function renderMail(state, app) {
  const mails = getMails();

  if (!mails.length) {
    return `<section class="panel"><div class="panel-heading"><h2>✉️ 邮件</h2></div>
      ${renderMailNotice(app)}
      <div class="mail-empty">
        <div class="mail-empty-icon">📭</div>
        <p>暂无新邮件</p>
        <p class="mail-empty-hint">成就、签到等奖励会通过邮件发放</p>
      </div></section>`;
  }

  const unreadCount = mails.filter((mail) => mail.status === "unread").length;

  let mailListHtml = "";
  for (const mail of mails) {
    const time = formatMailTime(mail.createdAt);
    const isReward = mail.type === "reward";
    const unreadDot = mail.status === "unread" ? '<span class="mail-dot"></span>' : "";

    let attachmentHtml = "";
    if (isReward && mail.attachments && mail.attachments.length) {
      attachmentHtml = `<div class="mail-attachments">
        ${mail.attachments.map((item) => `<span class="mail-attach-tag">${getAttachIcon(item.type)} ${item.name} x${item.amount}</span>`).join("")}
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
      <h2>✉️ 邮件${unreadCount ? ` <span class="mail-unread-badge">${unreadCount}</span>` : ""}</h2>
      <button class="text-button mail-claim-all" data-action="claim-all-mail">📥 一键领取</button>
    </div>
    ${renderMailNotice(app)}
    <div class="mail-list">${mailListHtml}</div>
  </section>`;
}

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
    const dot = header.querySelector(".mail-dot");
    if (dot) dot.remove();
  }
  app.render();
}

export function handleClaimMail(app, mailId) {
  const result = claimMail(mailId);
  if (!result) {
    app._mailNotice = {
      type: "warning",
      title: "暂时无法领取邮件附件",
      message: "这封邮件可能已经领取过，或当前没有可领取的附件。",
    };
    app._mailRetry = { action: "claim-mail", mailId };
    app.render();
    return;
  }

  if (result.attachments && result.attachments.length) {
    const rewardMap = {};
    for (const item of result.attachments) {
      rewardMap[item.type] = (rewardMap[item.type] || 0) + item.amount;
    }
    app.setState(addRewards(app.state, rewardMap));
    saveToLocal(app.state);

    const rewardText = result.attachments.map((item) => `${item.name} x${item.amount}`).join("、");
    app.addBattleLog(`📨 领取邮件附件：${rewardText}`);
    app._mailNotice = {
      type: "success",
      title: "邮件附件已领取",
      message: `${result.mailTitle || "奖励邮件"}中的附件已经发放到账。`,
    };
  } else {
    app._mailNotice = {
      type: "success",
      title: "邮件已处理",
      message: `${result.mailTitle || "当前邮件"}已标记为处理完成。`,
    };
  }
  app._mailRetry = null;

  app.render();
}

export function handleClaimAllMail(app) {
  const result = claimAllMails();
  if (!result || result.claimedCount === 0) {
    app._mailNotice = {
      type: "warning",
      title: "当前没有可领取的邮件",
      message: "收件箱里暂时没有新的奖励附件可批量领取。",
    };
    app._mailRetry = { action: "claim-all-mail" };
    app.addBattleLog("没有可领取的邮件。");
    app.render();
    return;
  }

  if (result.attachments && result.attachments.length) {
    const rewardMap = {};
    for (const item of result.attachments) {
      rewardMap[item.type] = (rewardMap[item.type] || 0) + item.amount;
    }
    app.setState(addRewards(app.state, rewardMap));
    saveToLocal(app.state);

    const rewardText = result.attachments.map((item) => `${item.name} x${item.amount}`).join("、");
    app.addBattleLog(`📨 一键领取 ${result.claimedCount} 封邮件：${rewardText}`);
  }

  app._mailNotice = {
    type: "success",
    title: "批量领取完成",
    message: `已处理 ${result.claimedCount} 封邮件，并同步领取可用附件。`,
  };
  app._mailRetry = null;
  app.render();
}
