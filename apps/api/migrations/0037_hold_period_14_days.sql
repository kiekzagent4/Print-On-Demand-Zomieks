-- Update default hold period from 7 to 14 days for refund protection
UPDATE platform_settings SET value = '14' WHERE key = 'hold_period_days';
