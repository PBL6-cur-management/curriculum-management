# Toggle Scale-out trên Oracle Cloud (`oci-scaleout`)

Stack Terraform độc lập tại `deploy/terraform/oci-scaleout/` cho phép **bật/tắt toàn bộ kiến trúc mở rộng tải đúng mục 2.2.3 & 3.3.1 của báo cáo** mà **không bao giờ chạm vào VM1 (`ctdt-demo`), cơ sở dữ liệu PostgreSQL, Redis, hay VCN gốc**.

## Kiến trúc khi Toggle ON
- **OCI Flexible Load Balancer** (`10–10 Mbps` Always Free mặc định, hoặc `-LbMaxMbps 100`), thuật toán `LEAST_CONNECTIONS`, healthcheck `/api/health` 10s/lần, HTTPS TLS + redirect HTTP 301.
- **Routing Policy (`routing.tf`):** `/*` đi riêng `web-vm1` (tránh lỗi 404 bundle khi rolling deploy), `/api/*` chia tải giữa VM1 và Instance Pool (`caddy-8080`).
- **VM1 (`ctdt-demo`):** giữ PostgreSQL 18, Redis 8 AOF, BullMQ worker, NFS `:2049` (`/srv/ctdt/files` + `/srv/ctdt/release-export`), Caddy `:443` + `:8080`.
- **VM2 Golden (`ctdt-demo-api2`, `VM.Standard.A1.Flex` `1 OCPU / 6 GB / 50 GB`):** dựng bản chuẩn + chụp Custom Image rồi `STOPPED`.
- **Instance Pool (`ctdt-demo-api-pool`, `min=1, max=3`) + Autoscaling (`>70%` thêm 1 VM, `<30%` bớt 1 VM, cooldown `300s`)** + **Dynamic Group / IAM Policy** cho instance-principal rebake.

## Cách bật / tắt

```powershell
# Bật (Option A: LB 10-10 Mbps Always Free ~$0/ngày)
powershell -ExecutionPolicy Bypass -File deploy/scale-out/toggle-on.ps1

# Hoặc bật với LB 10-100 Mbps đúng số đỉnh báo cáo (~$0.30/ngày)
powershell -ExecutionPolicy Bypass -File deploy/scale-out/toggle-on.ps1 -LbMaxMbps 100

# Tắt hoàn toàn sau demo (0s downtime, quay về 1 VM Always Free $0/tháng)
powershell -ExecutionPolicy Bypass -File deploy/scale-out/toggle-off.ps1
```
