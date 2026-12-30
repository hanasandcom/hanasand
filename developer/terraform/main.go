package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"regexp"
	"time"

	"github.com/hashicorp/terraform-plugin-sdk/v2/diag"
	"github.com/hashicorp/terraform-plugin-sdk/v2/helper/schema"
	"github.com/hashicorp/terraform-plugin-sdk/v2/helper/validation"
	"github.com/hashicorp/terraform-plugin-sdk/v2/plugin"
)

type api struct {
	client *http.Client
	token  string
}
type config struct {
	Port       int    `json:"port"`
	HealthPath string `json:"healthPath"`
}
type result struct {
	VM          string  `json:"vm"`
	Branch      string  `json:"branch"`
	Environment string  `json:"environment"`
	Config      *config `json:"config"`
}

func (c api) call(ctx context.Context, method string, body *config) (result, error) {
	var r result
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			return r, err
		}
	}
	req, err := http.NewRequestWithContext(ctx, method, "https://hanasand.com/api/backend/ai/delivery", &buf)
	if err != nil {
		return r, err
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Content-Type", "application/json")
	res, err := c.client.Do(req)
	if err != nil {
		return r, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return r, fmt.Errorf("delivery returned HTTP %d", res.StatusCode)
	}
	err = json.NewDecoder(res.Body).Decode(&r)
	return r, err
}

func syncConfig(ctx context.Context, d *schema.ResourceData, m any, method string) diag.Diagnostics {
	c := m.(api)
	current, err := c.call(ctx, "GET", nil)
	if err != nil {
		return diag.FromErr(err)
	}
	if current.VM != d.Get("vm") || current.Environment != d.Get("environment") || current.Branch != d.Get("branch") {
		return diag.Errorf("token scope differs from vm, environment or branch")
	}
	switch method {
	case "DELETE":
		if _, err = c.call(ctx, method, nil); err != nil {
			return diag.FromErr(err)
		}
		d.SetId("")
		return nil
	case "PUT":
		if d.Id() == "" && current.Config != nil {
			return diag.Errorf("delivery already configured, import it before changing it")
		}
		current, err = c.call(ctx, method, &config{d.Get("port").(int), d.Get("health_path").(string)})
		if err != nil {
			return diag.FromErr(err)
		}
	}
	if current.Config == nil {
		d.SetId("")
		return nil
	}
	d.SetId("delivery")
	if err = d.Set("port", current.Config.Port); err != nil {
		return diag.FromErr(err)
	}
	if err = d.Set("health_path", current.Config.HealthPath); err != nil {
		return diag.FromErr(err)
	}
	return nil
}
func action(method string) func(context.Context, *schema.ResourceData, any) diag.Diagnostics {
	return func(ctx context.Context, d *schema.ResourceData, m any) diag.Diagnostics {
		return syncConfig(ctx, d, m, method)
	}
}
func provider() *schema.Provider {
	r := &schema.Resource{
		CreateContext: action("PUT"), ReadContext: action("GET"), UpdateContext: action("PUT"), DeleteContext: action("DELETE"),
		Importer: &schema.ResourceImporter{StateContext: func(ctx context.Context, d *schema.ResourceData, m any) ([]*schema.ResourceData, error) {
			current, err := m.(api).call(ctx, "GET", nil)
			if err != nil {
				return nil, err
			}
			if d.Id() != "delivery" || current.Config == nil {
				return nil, fmt.Errorf("expected an existing delivery")
			}
			for k, v := range map[string]string{"vm": current.VM, "environment": current.Environment, "branch": current.Branch} {
				if err = d.Set(k, v); err != nil {
					return nil, err
				}
			}
			return []*schema.ResourceData{d}, nil
		}},
		Schema: map[string]*schema.Schema{
			"vm":          {Type: schema.TypeString, Required: true, ForceNew: true},
			"branch":      {Type: schema.TypeString, Required: true, ForceNew: true},
			"environment": {Type: schema.TypeString, Required: true, ForceNew: true, ValidateFunc: validation.StringInSlice([]string{"production", "staging"}, false)},
			"port":        {Type: schema.TypeInt, Required: true, ValidateFunc: validation.IntBetween(1, 65535)},
			"health_path": {Type: schema.TypeString, Required: true},
		}}
	return &schema.Provider{ResourcesMap: map[string]*schema.Resource{"hanasand_delivery": r},
		ConfigureContextFunc: func(context.Context, *schema.ResourceData) (any, diag.Diagnostics) {
			token := os.Getenv("HANASAND_DEPLOY_TOKEN")
			if !regexp.MustCompile("^hdeploy_[0-9a-f]{64}$").MatchString(token) {
				return nil, diag.Errorf("set HANASAND_DEPLOY_TOKEN")
			}
			return api{&http.Client{Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, token}, nil
		}}
}
func main() { plugin.Serve(&plugin.ServeOpts{ProviderFunc: provider}) }
