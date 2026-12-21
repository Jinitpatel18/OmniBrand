import React, { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast, showToast } from "@/lib/toast"; // Use our custom toast implementation

type SeoSettings = {
  title: string;
  description: string;
  openGraphTitle: string;
  openGraphDescription: string;
  twitterCardTitle: string;
  twitterCardDescription: string;
};

interface SeoSettingsFormProps {
  brandId: string;
  initialData?: SeoSettings;
  onSave: (data: SeoSettings) => void;
}

export const SeoSettingsForm: React.FC<SeoSettingsFormProps> = ({ brandId, initialData, onSave }) => {
  const [formData, setFormData] = useState<SeoSettings>({
    title: initialData?.title || "",
    description: initialData?.description || "",
    openGraphTitle: initialData?.openGraphTitle || "",
    openGraphDescription: initialData?.openGraphDescription || "",
    twitterCardTitle: initialData?.twitterCardTitle || "",
    twitterCardDescription: initialData?.twitterCardDescription || "",
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialData) {
      setFormData(initialData);
    }
  }, [initialData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const response = await fetch(`/api/seo/${brandId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!response.ok) throw new Error("Failed to save SEO settings");

      toast.success("SEO settings saved successfully!");
      onSave(formData);
    } catch (error) {
      toast.error("Error saving SEO settings. Please try again.");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700">Title</label>
        <Input
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          placeholder="Page Title"
          maxLength={60}
        />
        <p className="text-xs text-gray-500 mt-1">
          {formData.title.length}/60 characters
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">Description</label>
        <Textarea
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          placeholder="Meta Description"
          maxLength={160}
        />
        <p className="text-xs text-gray-500 mt-1">
          {formData.description.length}/160 characters
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">Open Graph Title</label>
        <Input
          value={formData.openGraphTitle}
          onChange={(e) => setFormData({ ...formData, openGraphTitle: e.target.value })}
          placeholder="OG:Title"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">Open Graph Description</label>
        <Textarea
          value={formData.openGraphDescription}
          onChange={(e) => setFormData({ ...formData, openGraphDescription: e.target.value })}
          placeholder="OG:Description"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">Twitter Card Title</label>
        <Input
          value={formData.twitterCardTitle}
          onChange={(e) => setFormData({ ...formData, twitterCardTitle: e.target.value })}
          placeholder="Twitter:Title"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">Twitter Card Description</label>
        <Textarea
          value={formData.twitterCardDescription}
          onChange={(e) => setFormData({ ...formData, twitterCardDescription: e.target.value })}
          placeholder="Twitter:Description"
        />
      </div>

      <Button type="submit" disabled={isLoading}>
        {isLoading ? "Saving..." : "Save SEO Settings"}
      </Button>
    </form>
  );
};