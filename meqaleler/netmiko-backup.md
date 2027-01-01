# Netmiko ilə switch-lərin konfiqurasiyasını avtomatik backup etmək

Dəyişiklikdən əvvəl konfiqurasiyanın backup-ını almaq hər şəbəkə mühəndisinin bildiyi qaydadır. Problem ondadır ki, hər switch-ə tək-tək qoşulub `show running-config` nəticəsini fayla köçürmək vaxt aparır, və yorulanda ən çox bunu atlayırsan. Mən bunu labda Python və Netmiko ilə avtomatlaşdırdım: script bütün cihazlara qoşulur, konfiqurasiyanı götürür və tarixli qovluqda saxlayır.

Bu script cihazlarda heç nə dəyişmir, yalnız oxuyur. Ona görə Netmiko ilə başlamaq üçün təhlükəsiz bir nümunədir.

## Mənim labım

- Python 3 və Netmiko 4 və ya daha yeni versiya
- 2 spine və 4 leaf, hamısı NX-OS, iki data center saytına bölünüb
- Hamısına ayrıca idarəetmə şəbəkəsindən (OOB, `10.199.101.0/24`) SSH ilə qoşuluram

```
        DC Site 1                     DC Site 2

        Spine-201                     Spine-202
      10.199.101.201                10.199.101.202
        /       \                     /       \
   Leaf-101   Leaf-102           Leaf-103   Leaf-104
     .101       .102               .103       .104
```

Cihazın nömrəsi ilə IP-nin sonu eynidir: Leaf-101 `10.199.101.101`, Spine-201 isə `10.199.101.201` ünvanındadır. Sən script-də öz labının ünvanlarını yaz.

## Nə etmək istəyirəm

1. Hər cihaza SSH ilə qoşulmaq.
2. `show running-config` komandasını icra etmək.
3. Nəticəni `backup/2027-01-05/` kimi tarixli qovluqda, cihazın adı ilə fayla yazmaq.
4. Cihazlardan birinə qoşulmaq alınmasa, script dayanmasın, növbəti cihaza keçsin. Sonda isə hansı cihazın backup-ının alınmadığını göstərsin.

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

ips = [
    "10.199.101.201",  # Spine-201
    "10.199.101.202",  # Spine-202
    "10.199.101.101",  # Leaf-101
    "10.199.101.102",  # Leaf-102
    "10.199.101.103",  # Leaf-103
    "10.199.101.104",  # Leaf-104
]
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
- **Cihazın adını promptdan götürürəm.** `conn.find_prompt()` cihazın promptunu qaytarır, məsələn `Leaf-101#`. Sondakı `#` və boşluğu kəsəndə hostname qalır. Fayl adı belə olur: `Leaf-101_10.199.101.101.cfg`.
- **`read_timeout=60`.** Böyük konfiqurasiyanın çıxışı gec gələ bilər, default gözləmə qısa qala bilər. Köhnə Netmiko versiyalarında bu parametr fərqli adlanır, ona görə Netmiko 4+ yazdım.
- **Boş cavabı xəta sayıram.** Bəzən komanda işləyir, amma çıxış boş gəlir. Boş faylı "OK" saymamaq üçün yoxlayıram.
- **Hər cihaz ayrıca `try/except`-də.** Biri qoşulmasa, script dayanmır.
- **Funksiya nəticəni qaytarır, çap etmir.** Nəticələr siyahıya yığılır, sonda toplu çap olunur.

## Nəticə

Aşağıdakı çıxışlar formatı göstərən nümunədir, real cihazdan götürülməyib. Burada Leaf-104-ün əlçatmaz olduğu hal göstərilir:

```
İstifadəçi adı: admin
Parol:
10.199.101.201 üçün başlayır...
10.199.101.202 üçün başlayır...
10.199.101.101 üçün başlayır...
10.199.101.102 üçün başlayır...
10.199.101.103 üçün başlayır...
10.199.101.104 üçün başlayır...

10.199.101.201: OK -> backup/2027-01-05/Spine-201_10.199.101.201.cfg
10.199.101.202: OK -> backup/2027-01-05/Spine-202_10.199.101.202.cfg
10.199.101.101: OK -> backup/2027-01-05/Leaf-101_10.199.101.101.cfg
10.199.101.102: OK -> backup/2027-01-05/Leaf-102_10.199.101.102.cfg
10.199.101.103: OK -> backup/2027-01-05/Leaf-103_10.199.101.103.cfg
10.199.101.104: XƏTA -> Qoşulma vaxtı bitdi (timeout)

Uğurlu: 5 / 6
```

Yaranan qovluqda yalnız uğurlu cihazların faylları olur:

```
$ ls backup/2027-01-05/
Leaf-101_10.199.101.101.cfg
Leaf-102_10.199.101.102.cfg
Leaf-103_10.199.101.103.cfg
Spine-201_10.199.101.201.cfg
Spine-202_10.199.101.202.cfg
```

Faylın başlanğıcı təxminən belə görünür:

```
!Command: show running-config

hostname Leaf-101

feature ospf
feature interface-vlan
feature lacp
```

## Faydalı davamı: iki günün fərqini görmək

Backup yalnız faylı saxlamaq üçün deyil. Dəyişiklikdən əvvəl və sonra alınan iki faylı müqayisə edəndə nəyin dəyişdiyini görürsən. Linux və ya Mac-də:

```
diff backup/2027-01-05/Leaf-101_10.199.101.101.cfg backup/2027-01-06/Leaf-101_10.199.101.101.cfg
```

Backup qovluğunu Git ilə izləsən, hər cihazın konfiqurasiya tarixçəsi hazır olar.

## Qarşılaşa biləcəyimiz xətalar

- **`NetmikoTimeoutException`:** IP əlçatmazdır, SSH söndürülüb və ya firewall bağlayır. Əvvəl `ping` və `ssh` ilə yoxla.
- **`NetmikoAuthenticationException`:** istifadəçi adı və ya parol yanlışdır.
- **Çıxış yarımçıq gəlir:** `read_timeout` dəyərini artır.
- **Yanlış `device_type`:** NX-OS üçün `cisco_nxos` yaz.
- **Fayl adında qəribə simvol:** hostname-də boşluq və ya xüsusi simvol olarsa, fayl yaranmaya bilər.

## Növbəti yazı

Növbəti yazıda eyni script-i `ThreadPoolExecutor` ilə işlədəcəyik və `for` loop-dan fərqini izah edəcəyik.
