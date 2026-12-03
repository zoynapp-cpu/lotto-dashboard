#!/usr/bin/env bash
# 국내 서버(우분투/데비안)에서 한 번 실행: 수집기를 설치하고 주기 실행을 등록한다.
#   curl -fsSL https://raw.githubusercontent.com/zoynapp-cpu/lotto-dashboard/main/server/setup.sh | bash
# 실행 후 화면에 나오는 "배포 키"를 GitHub 저장소 Deploy keys에 쓰기 권한으로 등록하면 끝.
set -euo pipefail

HOME_DIR="$HOME/lotto"
NODE_VER="v22.12.0"

mkdir -p "$HOME_DIR"
cd "$HOME_DIR"

# 1) Node.js (시스템 패키지 건드리지 않고 사용자 폴더에 설치)
if [ ! -x "$HOME_DIR/node/bin/node" ]; then
  case "$(uname -m)" in
    x86_64) ARCH=x64 ;;
    aarch64|arm64) ARCH=arm64 ;;
    *) echo "지원하지 않는 CPU: $(uname -m)"; exit 1 ;;
  esac
  echo "Node.js $NODE_VER 설치 중..."
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-$ARCH.tar.xz" -o node.tar.xz
  mkdir -p node && tar -xJf node.tar.xz -C node --strip-components=1 && rm node.tar.xz
fi
command -v git >/dev/null || { sudo apt-get update -y && sudo apt-get install -y git; }

# 2) GitHub 배포 키 (이 저장소에만 쓰기 가능한 전용 키)
KEY="$HOME/.ssh/lotto_deploy"
mkdir -p "$HOME/.ssh" && chmod 700 "$HOME/.ssh"
[ -f "$KEY" ] || ssh-keygen -t ed25519 -N "" -C "lotto-collector" -f "$KEY" >/dev/null
grep -q "Host github-lotto" "$HOME/.ssh/config" 2>/dev/null || cat >> "$HOME/.ssh/config" <<EOF
Host github-lotto
  HostName github.com
  User git
  IdentityFile $KEY
  IdentitiesOnly yes
EOF
chmod 600 "$HOME/.ssh/config"
ssh-keyscan -t ed25519 github.com >> "$HOME/.ssh/known_hosts" 2>/dev/null

# 3) 주기 실행 스크립트
cat > "$HOME_DIR/run.sh" <<'EOF'
#!/usr/bin/env bash
# 수집 → 바뀐 것만 커밋 → 푸시 (푸시되면 GitHub Pages가 자동 배포)
set -uo pipefail
cd "$HOME/lotto/repo" || exit 1
export PATH="$HOME/lotto/node/bin:$PATH"
exec 9>"$HOME/lotto/.lock"; flock -n 9 || exit 0
git pull -q --rebase origin main || { git rebase --abort 2>/dev/null; git reset -q --hard origin/main; }
node scripts/collect.mjs
git add site/data site/img
if ! git diff --cached --quiet; then
  git -c user.name="lotto-bot" -c user.email="lotto-bot@users.noreply.github.com" \
    commit -q -m "데이터 갱신 $(TZ=Asia/Seoul date '+%Y-%m-%d %H:%M')"
  git push -q origin main
fi
EOF
chmod +x "$HOME_DIR/run.sh"

# 4) 주기 등록 (한국 시간)
#   평소 20분마다 / 토 20:40~22:00(로또), 목 19:10~20:30(연금) 5분마다
CRON_TMP=$(mktemp)
crontab -l 2>/dev/null | grep -v 'lotto/run.sh' | grep -v '^CRON_TZ=Asia/Seoul' > "$CRON_TMP" || true
cat >> "$CRON_TMP" <<EOF
CRON_TZ=Asia/Seoul
*/20 * * * * $HOME_DIR/run.sh >> $HOME_DIR/collect.log 2>&1
*/5 20-21 * * 6 $HOME_DIR/run.sh >> $HOME_DIR/collect.log 2>&1
*/5 19-20 * * 4 $HOME_DIR/run.sh >> $HOME_DIR/collect.log 2>&1
EOF
crontab "$CRON_TMP" && rm "$CRON_TMP"

# 5) 동행복권 접속 시험 (국내 IP 확인)
echo
echo "동행복권 접속 시험:"
curl -s -m 15 -o /dev/null -w "  HTTP %{http_code} (%{time_total}s)\n" https://www.dhlottery.co.kr/lt645/result || echo "  접속 실패 — 이 서버에서도 막혀 있습니다"

echo
echo "────────────────────────────────────────"
echo "배포 키 (GitHub 저장소 → Settings → Deploy keys → Allow write access 체크):"
cat "$KEY.pub"
echo "────────────────────────────────────────"
echo "키 등록 후 아래 명령으로 저장소를 받고 첫 수집을 돌립니다:"
echo "  git clone github-lotto:zoynapp-cpu/lotto-dashboard.git $HOME_DIR/repo && $HOME_DIR/run.sh"
