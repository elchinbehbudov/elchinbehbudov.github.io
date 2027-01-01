# Netmiko ilə switch-lərin konfiqurasiyasını avtomatik backup etmək

Dəyişiklikdən əvvəl konfiqurasiyanın backup-ını almaq hər şəbəkə mühəndisinin bildiyi qaydadır. Problem ondadır ki, 10 switch-ə tək-tək qoşulub `show running-config` nəticəsini fayla köçürmək vaxt aparır, və yorulanda ən çox bunu atlayırsan. Mən bunu labda Python və Netmiko ilə avtomatlaşdırdım: script bütün cihazlara qoşulur, konfiqurasiyanı götürür və tarixli qovluqda saxlayır.

Bu script cihazlarda heç nə dəyişmir, yalnız oxuyur. Ona görə Netmiko ilə başlamaq üçün təhlükəsiz bir nümunədir.

## Mənim labım

- Python 3 və Netmiko 4 və ya daha yeni versiya
- 3 ədəd NX-OS cihazı, SSH ilə çatılan idarəetmə IP-ləri ilə

Yazıdakı IP-lər nümunədir: `192.0.2.11`, `192.0.2.12`, `192.0.2.13`. Sən öz labının ünvanlarını yaz.

## Quraşdırma

Hər layihə üçün ayrı virtual mühit açıram:

```
python -m venv venv
source venv/bin/activate
pip install netmiko
```

Windows-da ikinci sətir `venv\Scripts\activate` olur.

## Nə etmək istəyirəm

1. Hər cihaza SSH ilə qoşulmaq.
2. `show running-config` komandasını icra etmək.
3. Nəticəni `backup/2027-01-05/` kimi tarixli qovluqda, cihazın adı ilə fayla yazmaq.
4. Bir cihaz çatmasa, qalanları davam etdirmək və sonda hansının alınmadığını göstərmək.

## Script

```python
import getpass
from datetime import datetime
from pathlib import Path

from netmiko import ConnectHandler
from netmiko.exceptions import (
    NetmikoTimeoutException,
    NetmikoAuthenticationException,
)

ips = ["192.0.2.11", "192.0.2.12", "192.0.2.13"]
username = input("İstifadəçi adı: ")
password = getpass.getpass("Parol: ")

backup_dir = Path("backup") / datetime.now().strftime("%Y-%m-%d")
backup_dir.mkdir(parents=True, exist_ok=True)


def backup(ip):
    device = {
        "device_type": "cisco_nxos",
        "host": ip,
        "username": username,
        "password": password,
    }
    try:
        with ConnectHandler(**device) as conn:
            hostname = conn.find_prompt().rstrip("#> ")
            config = conn.send_command("show running-config", read_timeout=60)
            if not config.strip():
                return ip, "XƏTA", "Konfiqurasiya boş gəldi"
            file = backup_dir / f"{hostname}_{ip}.cfg"
            file.write_text(config)
            return ip, "OK", str(file)
    except NetmikoTimeoutException:
        return ip, "XƏTA", "Qoşulma vaxtı bitdi (timeout)"
    except NetmikoAuthenticationException:
        return ip, "XƏTA", "İstifadəçi adı və ya parol səhvdir"
    except Exception as e:
        return ip, "XƏTA", str(e)


results = []
for ip in ips:
    print(f"{ip} üçün başlayır...")
    results.append(backup(ip))

print()
for ip, status, info in results:
    print(f"{ip}: {status} -> {info}")

ok = sum(1 for _, status, _ in results if status == "OK")
print(f"\nUğurlu: {ok} / {len(results)}")
```

## Kodu necə oxuyuram

- **Qovluq adı tarixdən gəlir.** `datetime.now().strftime("%Y-%m-%d")` bu günün tarixini `2027-01-05` formatında verir. `mkdir(parents=True, exist_ok=True)` qovluq yoxdursa yaradır, varsa xəta vermir. Beləliklə hər gün ayrı qovluq alıram və köhnə backup-lar silinmir.
- **Cihazın adını promptdan götürürəm.** `conn.find_prompt()` cihazın promptunu qaytarır, məsələn `nxos-sw1#`. Sondakı `#` və boşluğu kəsəndə hostname qalır. Fayl adı belə olur: `nxos-sw1_192.0.2.11.cfg`.
- **`read_timeout=60`.** Böyük konfiqurasiyanın çıxışı gec gələ bilər, default gözləmə qısa qala bilər. Köhnə Netmiko versiyalarında bu parametr fərqli adlanır, ona görə Netmiko 4+ yazdım.
- **Boş cavabı xəta sayıram.** Bəzən komanda işləyir, amma çıxış boş gəlir. Boş faylı "OK" saymamaq üçün yoxlayıram.
- **Hər cihaz ayrıca `try/except`-də.** Biri qoşulmasa, script dayanmır.
- **Funksiya nəticəni qaytarır, çap etmir.** Nəticələr siyahıya yığılır, sonda toplu çap olunur.

## Nəticə

Aşağıdakı çıxışlar formatı göstərən nümunədir, real cihazdan götürülməyib. Burada üçüncü switch-in əlçatmaz olduğu hal göstərilir:

```
İstifadəçi adı: admin
Parol:
192.0.2.11 üçün başlayır...
192.0.2.12 üçün başlayır...
192.0.2.13 üçün başlayır...

192.0.2.11: OK -> backup/2027-01-05/nxos-sw1_192.0.2.11.cfg
192.0.2.12: OK -> backup/2027-01-05/nxos-sw2_192.0.2.12.cfg
192.0.2.13: XƏTA -> Qoşulma vaxtı bitdi (timeout)

Uğurlu: 2 / 3
```

Yaranan qovluqda yalnız uğurlu cihazların faylları olur:

```
$ ls backup/2027-01-05/
nxos-sw1_192.0.2.11.cfg
nxos-sw2_192.0.2.12.cfg
```

Faylın başlanğıcı təxminən belə görünür:

```
!Command: show running-config

hostname nxos-sw1

feature ospf
feature interface-vlan
feature lacp
```

## Faydalı davamı: iki günün fərqini görmək

Backup yalnız faylı saxlamaq üçün deyil. Dəyişiklikdən əvvəl və sonra alınan iki faylı müqayisə edəndə nəyin dəyişdiyini görürsən. Linux və ya Mac-də:

```
diff backup/2027-01-05/nxos-sw1_192.0.2.11.cfg backup/2027-01-06/nxos-sw1_192.0.2.11.cfg
```

Backup qovluğunu Git ilə izləsən, hər cihazın konfiqurasiya tarixçəsi hazır olar.

## Təhlükəsizlik

Backup faylları həssas məlumat saxlayır: hash olunmuş parollar, SNMP community string-lər, IP planı. Buna görə:

- Backup qovluğunu **public GitHub repoya və ya e-poçta qoyma**.
- Faylları yalnız səlahiyyətli adamların girə biləcəyi yerdə saxla.
- Yazıda real konfiqurasiya göstərmə, IP və adları dəyişdir.
- Parolu kodda saxlama, `getpass` və ya mühit dəyişəni işlət.

## Qarşılaşa biləcəyin xətalar

- **`NetmikoTimeoutException`:** IP əlçatmazdır, SSH söndürülüb və ya firewall bağlayır. Əvvəl `ping` və `ssh` ilə yoxla.
- **`NetmikoAuthenticationException`:** istifadəçi adı və ya parol yanlışdır.
- **Çıxış yarımçıq gəlir:** `read_timeout` dəyərini artır.
- **Yanlış `device_type`:** NX-OS üçün `cisco_nxos` yaz.
- **Fayl adında qəribə simvol:** hostname-də boşluq və ya xüsusi simvol olarsa, fayl yaranmaya bilər.

## Növbəti yazı

Növbəti yazıda eyni script-i `ThreadPoolExecutor` ilə paralel işlədəcəyəm ki, çox cihazda sürətli olsun. Ondan sonra konfiqurasiya göndərməyə (məsələn, VLAN) keçəcəyəm.