import { fill, useT } from "../lib/i18n"
import { api, cacheKeys } from "../lib/api"
import { toast } from "../lib/app"
import { copyText } from "../lib/clipboard"
import { useAsync } from "./common"
import { LinkIcon, UserPlus } from "./icons"

/**
 * Settings → Account: "Invite friends". The listener's own link
 * (beatra.app/desktop?invite=…) to copy, and how many friends signed in to
 * Beatra for the first time through it and still use it. Counts only:
 * nothing is promised for an invite.
 */
export function InviteSetting() {
  const t = useT()
  const { data, error, retry } = useAsync(() => api.referral(), [], cacheKeys.referral())

  const copy = () => {
    if (!data) return
    copyText(data.link).then(
      () => toast(t.linkCopied),
      () => toast(t.somethingWrong, { kind: "error" }),
    )
  }

  return (
    <div className="setting invite-setting">
      <UserPlus size={18} className="invite-icon" />
      <div className="s-text">
        <div>{t.inviteTitle}</div>
        <div className="s-hint">{t.inviteHint}</div>
        {data ? (
          <>
            <input className="invite-link" readOnly value={data.link} aria-label={t.inviteLinkLabel} spellCheck={false} onFocus={(e) => e.currentTarget.select()} />
            <div className="invite-counts">
              <span>{fill(t.inviteJoined, { count: data.joined })}</span>
              <span>{fill(t.inviteActive, { count: data.active })}</span>
            </div>
          </>
        ) : error ? (
          <div className="s-hint s-warn">
            {t.somethingWrong}{" "}
            <button type="button" className="link-btn" onClick={retry}>
              {t.retry}
            </button>
          </div>
        ) : (
          <div className="invite-link skeleton" aria-hidden="true" />
        )}
      </div>
      <button type="button" className="btn" disabled={!data} onClick={copy}>
        <LinkIcon size={14} /> {t.copyLink}
      </button>
    </div>
  )
}
