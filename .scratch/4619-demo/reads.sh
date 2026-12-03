set -u
cd /mnt/d/vibe/mycar/.tmp/v4537c-wt
for i in 1 2; do
  echo "=== READ $i"
  timeout 90 git -c http.version=HTTP/1.1 ls-remote origin refs/heads/master refs/heads/cand-4537c-entries
  echo "RC=$?"
  sleep 6
done
