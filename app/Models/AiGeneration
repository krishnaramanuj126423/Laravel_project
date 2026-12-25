<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiGeneration extends Model
{
    use HasFactory;

    protected $fillable = [
        'client_website_id',
        'brand_name',
        'industry',
        'layout_style',
        'mode',
        'prompt',
        'sections_json',
        'agent_summary',
        'generated_html',
    ];

    protected $casts = [
        'sections_json' => 'array',
    ];

    public function clientWebsite(): BelongsTo
    {
        return $this->belongsTo(ClientWebsite::class);
    }
}
