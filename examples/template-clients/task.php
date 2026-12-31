<?php
require_once __DIR__ . '/../../php/CiCd.php';
exit(\LinkFoundation\CiCd\runTask($argv[1], 'size'));
